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

NOMES = {404: "NAO_ENCONTRADO", 405: "METODO_INVALIDO"}
MENSAGENS = {404: "Não encontramos essa página."}


def _responder(status, codigo, mensagem, campos=None, cabecalhos=None):
    corpo = {"erro": {"codigo": codigo, "mensagem": mensagem, "campos": campos or {}}}
    return JSONResponse(corpo, status_code=status, headers=cabecalhos)


def registrar_erros(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    def erro_validacao(request: Request, erro: RequestValidationError):
        campos = {}
        for e in erro.errors():
            partes = [str(p) for p in e["loc"][1:]]
            campos.setdefault(".".join(partes) or "corpo", "Valor inválido")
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
