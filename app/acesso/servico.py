"""Consulta do nome, pedido com juramento e liberação pelo administrador."""

import re
import unicodedata
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.acesso.modelos import HistoricoExercito, PedidoAcesso
from app.auditoria.servico import registrar
from app.banco import agora
from app.contas.modelos import Cargo, Membro
from app.contas.servico import buscar_membro_ativo, senhas
from app.erros import ErroApp, erro_de_campo
from app.membros.servico import _buscar_cargo, _exigir_alcance, _travar_hierarquia

PRAZO_NOVO_PEDIDO = timedelta(hours=24)
RECRUTA = {
    "targaryen": "Recruta Targaryen",
    "mantos_dourados": "Recruta dos Mantos Dourados",
    "mantos_brancos": "Recruta dos Mantos Brancos",
    "nobres": "Nobre",
}


def _chave(texto: str) -> str:
    return texto.strip().lower()


def _pedido_pendente_por_nome(banco: Session, nome: str) -> PedidoAcesso | None:
    return banco.scalar(
        select(PedidoAcesso).where(
            PedidoAcesso.status == "pendente",
            func.lower(PedidoAcesso.nome_rp) == _chave(nome),
        )
    )


def _ultimo_recusado(banco: Session, nome: str) -> PedidoAcesso | None:
    return banco.scalar(
        select(PedidoAcesso)
        .where(
            PedidoAcesso.status == "recusado",
            func.lower(PedidoAcesso.nome_rp) == _chave(nome),
        )
        .order_by(PedidoAcesso.analisado_em.desc(), PedidoAcesso.id.desc())
    )


def consultar(banco: Session, nome: str) -> dict:
    if buscar_membro_ativo(banco, nome):
        return {"situacao": "membro", "pode_pedir": False}
    pendente = _pedido_pendente_por_nome(banco, nome)
    if pendente:
        return {
            "situacao": "pendente",
            "nome_rp": pendente.nome_rp,
            "exercito": pendente.exercito,
            "pode_pedir": False,
        }
    recusado = _ultimo_recusado(banco, nome)
    if recusado:
        espera = recusado.analisado_em and agora() - recusado.analisado_em < PRAZO_NOVO_PEDIDO
        return {
            "situacao": "recusado",
            "nome_rp": recusado.nome_rp,
            "exercito": recusado.exercito,
            "motivo": recusado.motivo_recusa,
            "pode_pedir": not espera,
        }
    return {"situacao": "desconhecido", "pode_pedir": True}


def _nome_de_membro_em_uso(banco: Session, nome: str) -> bool:
    chave = _chave(nome)
    if banco.scalar(
        select(Membro.id).where(Membro.usuario == chave, Membro.desligado_em.is_(None))
    ):
        return True
    return (
        banco.scalar(
            select(Membro.id).where(func.lower(Membro.nome) == chave, Membro.desligado_em.is_(None))
        )
        is not None
    )


def _discord_em_uso(banco: Session, discord: str) -> bool:
    if banco.scalar(
        select(Membro.id).where(Membro.discord == discord, Membro.desligado_em.is_(None))
    ):
        return True
    return (
        banco.scalar(
            select(PedidoAcesso.id).where(
                PedidoAcesso.discord == discord, PedidoAcesso.status == "pendente"
            )
        )
        is not None
    )


def criar_pedido(
    banco: Session, nome_rp: str, discord: str, senha: str, exercito: str
) -> PedidoAcesso:
    if _nome_de_membro_em_uso(banco, nome_rp):
        raise erro_de_campo("nome_rp", "Este nome no RP já pertence a um membro da casa.")
    if _pedido_pendente_por_nome(banco, nome_rp):
        raise erro_de_campo("nome_rp", "Este nome no RP já tem um pedido em andamento.")
    recusado = _ultimo_recusado(banco, nome_rp)
    if recusado and recusado.analisado_em and agora() - recusado.analisado_em < PRAZO_NOVO_PEDIDO:
        raise ErroApp(
            409,
            "PEDIDO_RECUSADO",
            "Este pedido não foi aceito pela casa. Aguarde para pedir de novo.",
        )
    if _discord_em_uso(banco, discord):
        raise erro_de_campo("discord", "Este Discord já está vinculado a um pedido ou a um membro.")
    pedido = PedidoAcesso(
        nome_rp=nome_rp,
        discord=discord,
        senha_hash=senhas.hash(senha),
        exercito=exercito,
        status="pendente",
    )
    banco.add(pedido)
    try:
        banco.commit()
    except IntegrityError as e:
        banco.rollback()
        raise ErroApp(
            409, "PEDIDO_EM_USO", "Este nome ou Discord já tem um pedido em andamento."
        ) from e
    banco.refresh(pedido)
    return pedido


def listar_pedidos(banco: Session, status: str) -> list[PedidoAcesso]:
    consulta = select(PedidoAcesso).where(PedidoAcesso.status == status)
    if status == "pendente":
        consulta = consulta.order_by(PedidoAcesso.jurado_em, PedidoAcesso.id)
    else:
        consulta = consulta.order_by(PedidoAcesso.analisado_em.desc(), PedidoAcesso.id.desc())
    return list(banco.scalars(consulta).all())


def _usuario_livre(banco: Session, nome: str) -> str:
    base = unicodedata.normalize("NFKD", nome)
    base = "".join(c for c in base if not unicodedata.combining(c)).lower()
    base = re.sub(r"[^a-z0-9]+", ".", base).strip(".")
    base = re.sub(r"\.+", ".", base)
    if len(base) < 3:
        base = (base + "membro")[:30]
    base = base[:30].strip(".")
    if len(base) < 3:
        base = "membro"
    candidato = base
    n = 2
    while banco.scalar(
        select(Membro.id).where(Membro.usuario == candidato, Membro.desligado_em.is_(None))
    ):
        sufixo = str(n)
        candidato = f"{base[: 30 - len(sufixo)]}{sufixo}"
        n += 1
    return candidato


def garantir_recrutas(banco: Session) -> None:
    """Cria os cargos de recruta no fim da hierarquia, se a casa já tiver o primeiro cargo."""
    if not banco.scalar(select(Cargo.id).where(Cargo.ordem == 1)):
        return
    mudou = False
    for nome in RECRUTA.values():
        if banco.scalar(select(Cargo.id).where(func.lower(Cargo.nome) == nome.lower())):
            continue
        ultima = banco.scalar(select(func.max(Cargo.ordem))) or 0
        banco.add(Cargo(nome=nome, ordem=ultima + 1, escopos=["ponto:bater"]))
        banco.flush()
        mudou = True
    if mudou:
        banco.commit()


def _cargo_recruta(banco: Session, exercito: str) -> Cargo:
    garantir_recrutas(banco)
    nome = RECRUTA[exercito]
    cargo = banco.scalar(select(Cargo).where(func.lower(Cargo.nome) == nome.lower()))
    if cargo:
        return cargo
    ultima = banco.scalar(select(func.max(Cargo.ordem))) or 0
    cargo = Cargo(nome=nome, ordem=ultima + 1, escopos=["ponto:bater"])
    banco.add(cargo)
    banco.flush()
    return cargo


def _buscar_pendente(banco: Session, pedido_id: int) -> PedidoAcesso:
    pedido = banco.get(PedidoAcesso, pedido_id)
    if not pedido:
        raise ErroApp(404, "NAO_ENCONTRADO", "Esse pedido não existe.")
    if pedido.status != "pendente":
        raise ErroApp(409, "CONFLITO", "Esse pedido já foi analisado.")
    return pedido


def liberar(banco: Session, eu: Membro, pedido_id: int, cargo_id: int | None) -> Membro:
    _travar_hierarquia(banco)
    pedido = _buscar_pendente(banco, pedido_id)
    if _nome_de_membro_em_uso(banco, pedido.nome_rp):
        raise ErroApp(409, "CONFLITO", "Já existe um membro com esse nome na casa.")
    cargo = _buscar_cargo(banco, cargo_id) if cargo_id else _cargo_recruta(banco, pedido.exercito)
    _exigir_alcance(eu, cargo)
    membro = Membro(
        nome=pedido.nome_rp,
        usuario=_usuario_livre(banco, pedido.nome_rp),
        senha_hash=pedido.senha_hash,
        senha_provisoria=False,
        cargo=cargo,
        discord=pedido.discord,
        exercito=pedido.exercito,
        origem="pedido_acesso",
    )
    banco.add(membro)
    banco.flush()
    pedido.status = "aprovado"
    pedido.analisado_em = agora()
    pedido.analisado_por = eu.id
    pedido.membro_id = membro.id
    registrar(banco, eu, "pedido.liberar", pedido.nome_rp, cargo.nome)
    try:
        banco.commit()
    except IntegrityError as e:
        banco.rollback()
        raise ErroApp(409, "CONFLITO", "Não deu para liberar este pedido agora.") from e
    banco.refresh(membro)
    return membro


def recusar(banco: Session, eu: Membro, pedido_id: int, motivo: str | None) -> PedidoAcesso:
    pedido = _buscar_pendente(banco, pedido_id)
    pedido.status = "recusado"
    pedido.analisado_em = agora()
    pedido.analisado_por = eu.id
    pedido.motivo_recusa = motivo or None
    registrar(banco, eu, "pedido.recusar", pedido.nome_rp, motivo)
    banco.commit()
    banco.refresh(pedido)
    return pedido


def mudar_exercito(banco: Session, eu: Membro, membro_id: int, exercito: str | None) -> Membro:
    from app.membros.servico import _buscar_membro

    _travar_hierarquia(banco)
    membro = _buscar_membro(banco, membro_id)
    _exigir_alcance(eu, membro.cargo)
    if membro.exercito == exercito:
        return membro
    banco.add(
        HistoricoExercito(
            membro_id=membro.id,
            exercito_anterior=membro.exercito,
            exercito_novo=exercito,
            alterado_por=eu.id,
        )
    )
    membro.exercito = exercito
    registrar(banco, eu, "membro.grupo", membro.nome, exercito or "sem grupo")
    banco.commit()
    return membro


def listar_membros_do_painel(banco: Session) -> list[Membro]:
    from app.membros.servico import listar_membros

    return listar_membros(banco)
