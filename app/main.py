"""Servidor do site Targaryen: entrega a página e responde à checagem de saúde."""

import logging

from fastapi import FastAPI, Request

from app.config import PASTA_SITE, PRODUCAO
from app.erros import registrar_erros

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

app = FastAPI(
    title="API do site Targaryen",
    # A documentação automática fica só no desenvolvimento.
    openapi_url=None if PRODUCAO else "/openapi.json",
)
registrar_erros(app)


@app.middleware("http")
async def cabecalhos(request: Request, seguir):
    """Cabeçalhos de segurança em toda resposta, da página e da API."""
    resposta = await seguir(request)
    resposta.headers["X-Content-Type-Options"] = "nosniff"
    resposta.headers["X-Frame-Options"] = "DENY"
    resposta.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if request.url.path.startswith("/api/"):
        resposta.headers["Cache-Control"] = "no-store"
    if PRODUCAO:
        resposta.headers["Strict-Transport-Security"] = "max-age=31536000"
    return resposta


@app.get("/api/saude", tags=["sistema"])
def saude() -> dict[str, str]:
    """Serve para um monitor saber se o servidor está de pé."""
    return {"status": "ok"}


# As rotas da API sempre ganham da página. Endereço que não existe devolve 404.
app.frontend("/", directory=PASTA_SITE, fallback=None)
