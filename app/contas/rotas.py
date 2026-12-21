from fastapi import APIRouter, Request, Response

from app.banco import BancoDep
from app.contas import servico
from app.contas.dependencias import NOME_COOKIE, LogadoDep, apagar_cookie, gravar_cookie
from app.contas.esquemas import Login, MembroPublico, SessaoAberta, TrocaDeSenha
from app.contas.modelos import Membro
from app.limite import ip_do_visitante, limitar

rotas = APIRouter(prefix="/api/sessao", tags=["sessão"])


def _resposta(membro: Membro) -> SessaoAberta:
    return SessaoAberta(
        membro=MembroPublico.model_validate(membro),
        escopos=membro.cargo.escopos,
        trocar_senha=membro.senha_provisoria,
    )


@rotas.post("")
def entrar(dados: Login, request: Request, resposta: Response, banco: BancoDep) -> SessaoAberta:
    ip = ip_do_visitante(request)
    limitar(banco, f"login:{ip}", maximo=50, minutos=15)
    limitar(banco, f"login:{ip}:{dados.usuario}", maximo=8, minutos=15)
    membro = servico.conferir_login(banco, dados.usuario, dados.senha)
    gravar_cookie(resposta, servico.abrir_sessao(banco, membro))
    return _resposta(membro)


@rotas.get("")
def quem_esta_logado(membro: LogadoDep) -> SessaoAberta:
    return _resposta(membro)


@rotas.delete("", status_code=204)
def sair(request: Request, resposta: Response, banco: BancoDep) -> None:
    if codigo := request.cookies.get(NOME_COOKIE):
        servico.fechar_sessao(banco, codigo)
    apagar_cookie(resposta)


@rotas.post("/senha", status_code=204)
def trocar_senha(
    dados: TrocaDeSenha, membro: LogadoDep, resposta: Response, banco: BancoDep
) -> None:
    limitar(banco, f"senha:{membro.id}", maximo=8, minutos=15)
    gravar_cookie(
        resposta, servico.trocar_senha(banco, membro, dados.senha_atual, dados.senha_nova)
    )
