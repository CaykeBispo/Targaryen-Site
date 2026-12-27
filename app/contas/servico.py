"""Regras do login: conferir senha, abrir, renovar e encerrar a sessão."""

import hashlib
import secrets
from datetime import timedelta

from pwdlib import PasswordHash
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.banco import agora
from app.contas.modelos import ESCOPOS, Cargo, Membro, Sessao
from app.erros import ErroApp
from app.limite import limpar_tentativas

DURACAO_SESSAO = timedelta(days=14)

senhas = PasswordHash.recommended()
# Comparar com algo mesmo sem membro deixa o tempo de resposta igual nos dois casos.
_HASH_FALSO = senhas.hash(secrets.token_urlsafe())


def _resumo(codigo: str) -> str:
    return hashlib.sha256(codigo.encode()).hexdigest()


def buscar_membro_ativo(banco: Session, nome: str) -> Membro | None:
    """Acha o membro pelo usuário de login ou pelo nome na casa, sem diferenciar maiúsculas."""
    chave = nome.strip().lower()
    if not chave:
        return None
    membro = banco.scalar(
        select(Membro).where(Membro.usuario == chave, Membro.desligado_em.is_(None))
    )
    if membro:
        return membro
    iguais = banco.scalars(
        select(Membro).where(func.lower(Membro.nome) == chave, Membro.desligado_em.is_(None))
    ).all()
    return iguais[0] if len(iguais) == 1 else None


def conferir_login(banco: Session, usuario: str, senha: str) -> Membro:
    membro = buscar_membro_ativo(banco, usuario)
    certa = senhas.verify(senha, membro.senha_hash if membro else _HASH_FALSO)
    if not membro or not certa:
        raise ErroApp(401, "LOGIN_INVALIDO", "Usuário ou senha não conferem.")
    return membro


def abrir_sessao(banco: Session, membro: Membro) -> str:
    # Aproveita o login para jogar fora o que venceu; dispensa tarefa agendada.
    banco.execute(delete(Sessao).where(Sessao.expira_em < agora()))
    limpar_tentativas(banco)
    codigo = secrets.token_urlsafe(32)
    banco.add(
        Sessao(codigo_hash=_resumo(codigo), membro_id=membro.id, expira_em=agora() + DURACAO_SESSAO)
    )
    banco.commit()
    return codigo


def buscar_sessao(banco: Session, codigo: str) -> tuple[Membro, bool] | None:
    """Devolve o membro e se a sessão foi renovada (acontece na metade do prazo)."""
    sessao = banco.get(Sessao, _resumo(codigo))
    if not sessao or sessao.expira_em <= agora() or sessao.membro.desligado_em:
        return None
    renovar = sessao.expira_em - agora() < DURACAO_SESSAO / 2
    if renovar:
        sessao.expira_em = agora() + DURACAO_SESSAO
        banco.commit()
    return sessao.membro, renovar


def fechar_sessao(banco: Session, codigo: str) -> None:
    banco.execute(delete(Sessao).where(Sessao.codigo_hash == _resumo(codigo)))
    banco.commit()


def encerrar_sessoes(banco: Session, membro: Membro) -> None:
    """Derruba a pessoa em todos os aparelhos. Não faz commit."""
    banco.execute(delete(Sessao).where(Sessao.membro_id == membro.id))


def trocar_senha(banco: Session, membro: Membro, atual: str, nova: str) -> str:
    """Troca a senha, encerra todos os logins da pessoa e devolve o código de um novo."""
    if not senhas.verify(atual, membro.senha_hash):
        raise ErroApp(
            422,
            "VALIDACAO",
            "Confira os campos destacados.",
            {"senha_atual": "A senha atual não confere"},
        )
    if nova == atual:
        raise ErroApp(
            422,
            "VALIDACAO",
            "Confira os campos destacados.",
            {"senha_nova": "Escolha uma senha diferente da atual"},
        )
    membro.senha_hash = senhas.hash(nova)
    membro.senha_provisoria = False
    encerrar_sessoes(banco, membro)
    return abrir_sessao(banco, membro)


def criar_lider(banco: Session, nome: str, usuario: str, senha: str, nome_cargo: str) -> Membro:
    """Primeiro acesso: cria o cargo do topo, se ainda não houver, e um membro nele."""
    cargo = banco.scalar(select(Cargo).where(Cargo.ordem == 1))
    if not cargo:
        cargo = Cargo(nome=nome_cargo, ordem=1, escopos=list(ESCOPOS))
    membro = Membro(nome=nome, usuario=usuario, senha_hash=senhas.hash(senha), cargo=cargo)
    banco.add(membro)
    try:
        banco.commit()
    except IntegrityError as e:
        banco.rollback()
        raise ErroApp(
            409,
            "USUARIO_EM_USO",
            "Já existe um membro com esse usuário.",
            {"usuario": "Usuário já cadastrado"},
        ) from e
    return membro
