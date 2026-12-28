import pytest


@pytest.fixture
def ana(entrar_como):
    return entrar_como("ana", escopos=["noticias:criar", "noticias:editar", "noticias:apagar"])


def noticia(n=1):
    return {"titulo": f"Notícia {n}", "resumo": "Um resumo", "corpo": "Texto.\n\nOutro."}


def test_publicar_corrigir_e_apagar(ana, visitante):
    r = ana.post("/api/noticias", json=noticia())
    assert r.status_code == 201
    criada = r.json()
    assert criada["autor"] == "Ana"
    endereco = f"/api/noticias/{criada['id']}"
    assert visitante.get(endereco).json() == criada
    r = ana.patch(endereco, json=noticia(2))
    assert r.json() == criada | {"titulo": "Notícia 2"}
    assert ana.delete(endereco).status_code == 204
    assert visitante.get(endereco).status_code == 404
    assert ana.patch(endereco, json=noticia()).status_code == 404


def test_paginas(ana, visitante):
    vazia = visitante.get("/api/noticias").json()
    assert vazia == {"itens": [], "pagina": 1, "total_paginas": 1, "total": 0}
    for n in range(1, 6):
        ana.post("/api/noticias", json=noticia(n))
    primeira = visitante.get("/api/noticias").json()
    assert [i["titulo"][-1] for i in primeira["itens"]] == ["5", "4", "3", "2"]
    assert "corpo" not in primeira["itens"][0]
    ultima = visitante.get("/api/noticias?pagina=99").json()
    assert (ultima["pagina"], ultima["total_paginas"], ultima["total"]) == (2, 2, 5)
    assert [i["titulo"][-1] for i in ultima["itens"]] == ["1"]


def test_campos_invalidos(ana):
    r = ana.post("/api/noticias", json={"titulo": "x", "resumo": "ok sim", "corpo": "  "})
    assert set(r.json()["erro"]["campos"]) == {"titulo", "corpo"}
    r = ana.post("/api/noticias", json=noticia() | {"autor": "Outra pessoa"})
    assert set(r.json()["erro"]["campos"]) == {"autor"}


def test_noticia_fica_quando_o_autor_sai(ana, visitante, banco):
    from sqlalchemy import update

    from app.banco import agora
    from app.contas.modelos import Membro

    ana.post("/api/noticias", json=noticia())
    banco.execute(update(Membro).values(desligado_em=agora()))
    banco.commit()
    assert visitante.get("/api/noticias").json()["itens"][0]["autor"] == "Ana"
