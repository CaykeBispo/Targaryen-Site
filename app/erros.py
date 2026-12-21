"""Um formato só de erro para a API inteira:
{"erro": {"codigo": "...", "mensagem": "...", "campos": {"campo": "problema"}}}
"""

import logging
import uuid

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

log = logging.getLogger(__name__)

NOMES = {404: "NAO_ENCONTRADO", 405: "METODO_INVALIDO", 413: "PEDIDO_GRANDE"}
MENSAGENS = {404: "Não encontramos essa página."}


class ErroApp(Exception):  # noqa: N818
    """Erro esperado. O texto da mensagem aparece para o usuário."""

    def __init__(
        self,
        status: int,
        codigo: str,
        mensagem: str,
        campos: dict[str, str] | None = None,
        cabecalhos: dict[str, str] | None = None,
    ):
        super().__init__(mensagem)
        self.status, self.codigo, self.mensagem = status, codigo, mensagem
        self.campos, self.cabecalhos = campos or {}, cabecalhos


def erro_de_campo(campo: str, problema: str) -> ErroApp:
    """422 com o problema ao lado do campo, no mesmo formato da validação automática."""
    return ErroApp(422, "VALIDACAO", "Confira os campos destacados.", {campo: problema})


def traduzir(erro: dict) -> str:
    """Troca a mensagem em inglês da validação por uma que o visitante entende."""
    tipo, ctx = erro["type"], erro.get("ctx", {})
    if tipo == "value_error":
        # Só mensagens escritas por nós (ValueError); bibliotecas respondem em inglês.
        causa = ctx.get("error")
        return str(causa) if type(causa) is ValueError else "Valor inválido"
    return {
        "missing": "Campo obrigatório",
        "string_too_short": f"Use pelo menos {ctx.get('min_length')} caracteres",
        "string_too_long": f"Use no máximo {ctx.get('max_length')} caracteres",
        "string_pattern_mismatch": "Use só letras sem acento, números, ponto ou traço",
        "too_short": f"Adicione pelo menos {ctx.get('min_length')}",
        "too_long": f"Use no máximo {ctx.get('max_length')}",
        "extra_forbidden": "Campo não aceito",
    }.get(tipo, "Valor inválido")


def _responder(status, codigo, mensagem, campos=None, cabecalhos=None):
    corpo = {"erro": {"codigo": codigo, "mensagem": mensagem, "campos": campos or {}}}
    return JSONResponse(corpo, status_code=status, headers=cabecalhos)


def registrar_erros(app: FastAPI) -> None:
    @app.exception_handler(ErroApp)
    def erro_app(request: Request, erro: ErroApp):
        return _responder(erro.status, erro.codigo, erro.mensagem, erro.campos, erro.cabecalhos)

    @app.exception_handler(RequestValidationError)
    def erro_validacao(request: Request, erro: RequestValidationError):
        if any(e["type"] == "json_invalid" for e in erro.errors()):
            return _responder(400, "JSON_INVALIDO", "O pedido chegou em um formato inválido.")
        campos = {}
        for e in erro.errors():
            partes = [str(p) for p in e["loc"][1:]]
            campos.setdefault(".".join(partes) or "corpo", traduzir(e))
        return _responder(422, "VALIDACAO", "Confira os campos destacados.", campos)

    @app.exception_handler(HTTPException)
    def erro_http(request: Request, erro: HTTPException):
        return _responder(
            erro.status_code,
            NOMES.get(erro.status_code, "ERRO"),
            MENSAGENS.get(erro.status_code, "Não foi possível atender o pedido."),
            cabecalhos=erro.headers,
        )

    @app.exception_handler(Exception)
    def erro_inesperado(request: Request, erro: Exception):
        # O visitante recebe um número; o detalhe fica só no log.
        ref = uuid.uuid4().hex[:8]
        log.error("erro %s em %s %s", ref, request.method, request.url.path, exc_info=erro)
        return _responder(500, "INTERNO", f"Algo deu errado. Informe o código {ref} ao suporte.")
