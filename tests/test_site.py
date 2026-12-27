import pytest
from fastapi.testclient import TestClient

from app.config import PASTA_SITE
from app.main import app


@pytest.fixture
def cliente():
    return TestClient(app)


def test_pagina_inicial_abre(cliente):
    r = cliente.get("/")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/html")
    assert "Targaryen" in r.text


PAGINAS = [
    "/noticias.html",
    "/membros.html",
    "/formularios.html",
    "/entrar.html",
    "/painel.html",
]


@pytest.mark.parametrize("caminho", PAGINAS)
def test_paginas_do_site_abrem(cliente, caminho):
    r = cliente.get(caminho)
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/html")
    assert "Targaryen" in r.text


@pytest.mark.parametrize(
    ("caminho", "tipo"),
    [
        ("/css/base.css", "text/css"),
        ("/js/api.js", "text/javascript"),
        ("/img/icones.svg", "image/svg+xml"),
        ("/img/logo-96.png", "image/png"),
        ("/img/escudo-targaryen.png", "image/png"),
        ("/img/escudo-mantos-dourados.png", "image/png"),
        ("/img/escudo-mantos-brancos.png", "image/png"),
        ("/img/escudo-nobre.png", "image/png"),
        ("/img/pergaminho-aberto.webp", "image/webp"),
        ("/img/pergaminho-fechado.webp", "image/webp"),
        ("/img/favicon.png", "image/png"),
        ("/img/logo-512.webp", "image/webp"),
        ("/img/casas/greyjoy.webp", "image/webp"),
        ("/img/ovo.webp", "image/webp"),
        ("/img/ovo-rachadura.webp", "image/webp"),
        ("/js/dragao-player.js", "text/javascript"),
        ("/js/estrategia-editor.js", "text/javascript"),
        ("/js/arrastar.js", "text/javascript"),
        ("/css/estrategias.css", "text/css"),
        ("/img/campo-batalha.jpg", "image/jpeg"),
        ("/img/dragao/manifesto.json", "application/json"),
        ("/img/dragao-deitado.webp", "image/webp"),
        ("/img/dragao-deitado-parado.webp", "image/webp"),
    ],
)
def test_arquivos_das_paginas_saem_com_o_tipo_certo(cliente, caminho, tipo):
    # Módulo JavaScript com tipo errado é recusado pelo navegador.
    r = cliente.get(caminho)
    assert r.status_code == 200
    assert r.headers["content-type"].startswith(tipo)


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


def test_navegador_confere_se_o_arquivo_mudou(cliente):
    r = cliente.get("/js/painel.js")
    assert r.headers["cache-control"] == "no-cache"
    r = cliente.get("/js/painel.js", headers={"If-None-Match": r.headers["etag"]})
    assert r.status_code == 304


def test_todos_os_quadros_do_dragao_existem(cliente):
    sequencias = cliente.get("/img/dragao/manifesto.json").json()["sequencias"]
    for nome, sequencia in sequencias.items():
        for i in range(sequencia["quadros"]):
            assert (PASTA_SITE / "img" / "dragao" / nome / f"{i:03}.webp").is_file()


def test_quadros_do_dragao_ficam_guardados_no_navegador(cliente):
    r = cliente.get("/img/dragao/voo/000.webp")
    assert r.status_code == 200
    assert "immutable" in r.headers["cache-control"]
    # Um quadro que falta não pode ficar guardado como erro.
    r = cliente.get("/img/dragao/voo/999.webp")
    assert r.status_code == 404
    assert r.headers["cache-control"] == "no-cache"
