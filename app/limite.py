"""Limite de tentativas guardado no Postgres: vale para todos os processos, sem Redis."""

import hashlib
from datetime import timedelta

from fastapi import Request
from sqlalchemy import Index, delete, func, select
from sqlalchemy.orm import Mapped, Session

from app.banco import Base, CriadoEm, Id, agora
from app.config import NA_VERCEL
from app.erros import ErroApp


class Tentativa(Base):
    __tablename__ = "tentativa"
    __table_args__ = (Index(None, "chave", "criado_em"),)

    id: Mapped[Id]
    chave: Mapped[str]
    criado_em: Mapped[CriadoEm]


def ip_do_visitante(request: Request) -> str:
    # Na Vercel quem conecta é o proxy dela, que escreve o IP real neste cabeçalho.
    # Fora de lá qualquer um poderia inventar o cabeçalho, então ele é ignorado.
    if NA_VERCEL and (ip := request.headers.get("x-real-ip")):
        return ip
    return request.client.host if request.client else "desconhecido"


def limitar(banco: Session, chave: str, maximo: int, minutos: int) -> None:
    """Registra uma tentativa e recusa se passou do máximo. Faz commit."""
    # Guarda só o resumo, para usuário e IP não ficarem legíveis na tabela.
    chave = hashlib.sha256(chave.encode()).hexdigest()
    # A trava faz pedidos simultâneos da mesma chave serem contados um por vez.
    banco.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(chave, 0))))
    inicio = agora() - timedelta(minutes=minutos)
    total = banco.scalar(
        select(func.count()).where(Tentativa.chave == chave, Tentativa.criado_em > inicio)
    )
    if total >= maximo:
        banco.rollback()
        raise ErroApp(
            429,
            "MUITAS_TENTATIVAS",
            f"Muitas tentativas. Espere {minutos} minutos.",
            cabecalhos={"Retry-After": str(minutos * 60)},
        )
    banco.add(Tentativa(chave=chave))
    banco.commit()


def limpar_tentativas(banco: Session) -> None:
    """Apaga o que já não conta para nenhum limite. Não faz commit."""
    banco.execute(delete(Tentativa).where(Tentativa.criado_em < agora() - timedelta(days=1)))
