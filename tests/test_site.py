import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def cliente():
    return TestClient(app)


def test_pagina_inicial_abre(cliente):
    r = cliente.get("/")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/html")
    assert "Targaryen" in r.text


def test_saude_responde_ok_sem_cache(cliente):
    r = cliente.get("/api/saude")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}
    assert r.headers["cache-control"] == "no-store"


@pytest.mark.parametrize("caminho", ["/", "/api/saude", "/nao-existe"])
def test_cabecalhos_de_seguranca(cliente, caminho):
    r = cliente.get(caminho)
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert r.headers["referrer-policy"] == "strict-origin-when-cross-origin"


@pytest.mark.parametrize("caminho", ["/nao-existe", "/api/nao-existe"])
def test_endereco_desconhecido_devolve_404_no_formato_padrao(cliente, caminho):
    r = cliente.get(caminho)
    assert r.status_code == 404
    assert r.json()["erro"]["codigo"] == "NAO_ENCONTRADO"


def test_metodo_errado_devolve_405_no_formato_padrao(cliente):
    r = cliente.post("/api/saude")
    assert r.status_code == 405
    assert r.json()["erro"]["codigo"] == "METODO_INVALIDO"


FORA_DA_PASTA = ["/../pyproject.toml", "/%2e%2e/pyproject.toml", "/..%2fAGENTS.md"]


@pytest.mark.parametrize("caminho", FORA_DA_PASTA)
def test_nao_entrega_arquivo_de_fora_da_pasta_do_site(cliente, caminho):
    r = cliente.get(caminho)
    assert r.status_code == 404
    assert "[project]" not in r.text
