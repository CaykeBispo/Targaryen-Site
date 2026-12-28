"""Quem está chamando? Use MembroDep em toda rota que não for pública."""

from typing import Annotated

from fastapi import Depends, Request, Response

from app.banco import BancoDep
from app.config import config
from app.contas import servico
from app.contas.modelos import Membro
from app.erros import ErroApp

# Com __Host-, o navegador só aceita o cookie em HTTPS e deste endereço exato.
NOME_COOKIE = "__Host-sessao" if config.producao else "sessao"


def gravar_cookie(resposta: Response, codigo: str) -> None:
    resposta.set_cookie(
        NOME_COOKIE,
        codigo,
        max_age=int(servico.DURACAO_SESSAO.total_seconds()),
        httponly=True,
        secure=config.producao,
        samesite="lax",
        path="/",
    )


def apagar_cookie(resposta: Response) -> None:
    resposta.delete_cookie(
        NOME_COOKIE, httponly=True, secure=config.producao, samesite="lax", path="/"
    )


def membro_logado(request: Request, resposta: Response, banco: BancoDep) -> Membro:
    """Aceita também quem ainda está com a senha provisória. Só para as rotas de sessão."""
    codigo = request.cookies.get(NOME_COOKIE)
    achado = servico.buscar_sessao(banco, codigo) if codigo else None
    if not achado:
        raise ErroApp(401, "NAO_AUTENTICADO", "Entre na sua conta para continuar.")
    membro, renovada = achado
    if renovada:
        gravar_cookie(resposta, codigo)
    return membro


LogadoDep = Annotated[Membro, Depends(membro_logado)]


def membro_atual(membro: LogadoDep) -> Membro:
    if membro.senha_provisoria:
        raise ErroApp(403, "TROCAR_SENHA", "Troque a senha provisória para continuar.")
    return membro


MembroDep = Annotated[Membro, Depends(membro_atual)]


def conferir_escopo(membro: Membro, escopo: str) -> None:
    if escopo not in membro.cargo.escopos:
        raise ErroApp(403, "SEM_PERMISSAO", "Seu cargo não tem permissão para isso.")


def conferir_algum(membro: Membro, *escopos: str) -> None:
    if not any(escopo in membro.cargo.escopos for escopo in escopos):
        raise ErroApp(403, "SEM_PERMISSAO", "Seu cargo não tem permissão para isso.")


def com_escopo(escopo: str):
    """Uso: `membro: Annotated[Membro, Depends(com_escopo("noticias:criar"))]`."""

    def conferir(membro: MembroDep) -> Membro:
        conferir_escopo(membro, escopo)
        return membro

    return Depends(conferir)


def com_algum(*escopos: str):
    """Aceita quem tiver pelo menos um dos papéis pedidos."""

    def conferir(membro: MembroDep) -> Membro:
        conferir_algum(membro, *escopos)
        return membro

    return Depends(conferir)
