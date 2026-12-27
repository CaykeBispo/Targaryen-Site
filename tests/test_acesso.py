"""Toda rota exige login, a menos que esteja nesta lista. Rota nova esquecida quebra o teste."""

import re

import pytest
from fastapi.testclient import TestClient

from app import banco
from app.contas.modelos import ESCOPOS
from app.main import app
from tests.conftest import SENHA

PUBLICAS = {
    ("GET", "/api/saude"),
    ("POST", "/api/sessao"),
    ("DELETE", "/api/sessao"),
    ("GET", "/api/resumo"),
    ("GET", "/api/membros"),
    ("GET", "/api/noticias"),
    ("GET", "/api/noticias/{noticia_id}"),
    ("GET", "/api/formularios"),  # com ?todos=1 exige permissão, conferido em test_formularios
    ("POST", "/api/formularios/{formulario_id}/respostas"),
    ("POST", "/api/acesso/consultar"),
    ("POST", "/api/acesso/pedidos"),
}
# Só pedem login; qualquer cargo pode.
SEM_ESCOPO = {
    ("GET", "/api/sessao"),
    ("POST", "/api/sessao/senha"),
    ("GET", "/api/cargos"),
    ("GET", "/api/painel/resumo"),
    ("GET", "/api/estrategias"),  # cada um só recebe as que pode ver
    ("GET", "/api/estrategias/{estrategia_id}"),
}


def todas():
    return {(m.upper(), c) for c, ops in app.openapi()["paths"].items() for m in ops}


def test_lista_esta_em_dia():
    assert todas() >= PUBLICAS


def erro(navegador, metodo, caminho):
    r = navegador.request(metodo, re.sub(r"\{.*?\}", "1", caminho))
    return r.status_code, r.json()["erro"]["codigo"]


def test_sem_login_recebe_401(visitante):
    rotas = sorted(todas() - PUBLICAS)
    assert [r for r in rotas if erro(visitante, *r) != (401, "NAO_AUTENTICADO")] == []


def test_cargo_sem_permissao_recebe_403(entrar_como):
    ana = entrar_como("ana", escopos=())
    rotas = sorted(todas() - PUBLICAS - SEM_ESCOPO)
    assert len(rotas) > 10
    assert [r for r in rotas if erro(ana, *r) != (403, "SEM_PERMISSAO")] == []


def test_senha_provisoria_barra_o_painel(entrar_como):
    ana = entrar_como("ana", escopos=ESCOPOS, provisoria=True)
    rotas = sorted(todas() - PUBLICAS - {("GET", "/api/sessao"), ("POST", "/api/sessao/senha")})
    assert [r for r in rotas if erro(ana, *r) != (403, "TROCAR_SENHA")] == []


def test_envio_grande_demais_e_recusado(visitante):
    assert visitante.post("/api/sessao", content=b"a" * 1_500_000).status_code == 413


def test_sem_banco_o_site_abre_e_o_login_avisa(monkeypatch):
    monkeypatch.setattr(banco, "motor", None)
    cliente = TestClient(app)
    assert cliente.get("/").status_code == 200
    r = cliente.post("/api/sessao", json={"usuario": "ana", "senha": "x"})
    assert (r.status_code, r.json()["erro"]["codigo"]) == (503, "SEM_BANCO")


@pytest.mark.parametrize("prefixo", ["postgres://", "postgresql://", "postgresql+psycopg://"])
def test_aceita_o_endereco_como_o_supabase_mostra(prefixo):
    from app.config import Config

    c = Config(_env_file=None, database_url=f"{prefixo}u:{SENHA}@h:6543/postgres")
    assert c.database_url == f"postgresql+psycopg://u:{SENHA}@h:6543/postgres"
    assert SENHA not in repr(c)
