"""Grava uma linha de auditoria. Quem chama faz o commit junto com a ação."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auditoria.modelos import Auditoria
from app.contas.modelos import Membro

MAXIMO_NA_LISTA = 200


def registrar(banco: Session, eu: Membro, acao: str, alvo: str, detalhe: str | None = None) -> None:
    banco.add(
        Auditoria(
            ator_id=eu.id,
            ator_nome=eu.nome,
            acao=acao,
            alvo=alvo[:120],
            detalhe=detalhe[:500] if detalhe else None,
        )
    )


def listar(banco: Session) -> list[Auditoria]:
    return banco.scalars(
        select(Auditoria)
        .order_by(Auditoria.quando.desc(), Auditoria.id.desc())
        .limit(MAXIMO_NA_LISTA)
    ).all()
