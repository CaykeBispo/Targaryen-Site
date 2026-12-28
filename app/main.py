"""Servidor do site Targaryen: entrega as páginas e responde à API."""

import logging
import mimetypes
from urllib.parse import urlsplit

from fastapi import Depends, FastAPI, Request

from app.acesso.rotas import rotas as rotas_acesso
from app.auditoria.rotas import rotas as rotas_auditoria
from app.config import PASTA_SITE, config
from app.contas.rotas import rotas as rotas_contas
from app.erros import ErroApp, registrar_erros
from app.estrategias.rotas import rotas as rotas_estrategias
from app.formularios.rotas import rotas as rotas_formularios
from app.membros.rotas import rotas as rotas_membros
from app.noticias.rotas import rotas as rotas_noticias
from app.painel.rotas import rotas as rotas_painel
from app.ponto.rotas import rotas as rotas_ponto

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


def conferir_origem(request: Request) -> None:
    """Impede que outro site use o login do visitante para gravar algo (CSRF)."""
    if request.method in {"GET", "HEAD", "OPTIONS"}:
        return
    origem = request.headers.get("origin")
    if origem and urlsplit(origem).netloc != request.headers.get("host"):
        raise ErroApp(403, "ORIGEM_RECUSADA", "Pedido recusado.")


# O Python da Vercel não conhece .webp e mandaria as imagens sem o tipo certo.
mimetypes.add_type("image/webp", ".webp")

app = FastAPI(
    title="API do site Targaryen",
    # A documentação automática fica só no desenvolvimento.
    openapi_url=None if config.producao else "/openapi.json",
    max_body_size=1_000_000,
    dependencies=[Depends(conferir_origem)],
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
    elif request.url.path.startswith("/img/dragao/") and resposta.status_code in {200, 304}:
        # Os 225 quadros do dragão: sem isto, cada visita perguntaria por todos de novo.
        # Ao trocar os quadros, troque também o nome da pasta.
        resposta.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    else:
        # O navegador guarda o arquivo, mas pergunta se mudou antes de usar.
        resposta.headers["Cache-Control"] = "no-cache"
    if config.producao:
        resposta.headers["Strict-Transport-Security"] = "max-age=31536000"
    return resposta


@app.get("/api/saude", tags=["sistema"])
def saude() -> dict[str, str]:
    """Serve para um monitor saber se o servidor está de pé."""
    return {"status": "ok"}


for rotas in (
    rotas_contas,
    rotas_acesso,
    rotas_membros,
    rotas_ponto,
    rotas_formularios,
    rotas_noticias,
    rotas_estrategias,
    rotas_painel,
    rotas_auditoria,
):
    app.include_router(rotas)

# As rotas da API sempre ganham da página. Endereço que não existe devolve 404.
app.frontend("/", directory=PASTA_SITE, fallback=None)
