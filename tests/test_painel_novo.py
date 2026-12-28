from datetime import timedelta

from app.banco import agora
from app.ponto.modelos import Ponto


def test_papeis_estreitos_nao_herdam_o_pacote_antigo(entrar_como):
    so_cadastra = entrar_como("ana", escopos=["membros:cadastrar"])
    assert so_cadastra.get("/api/painel/membros").status_code == 403
    assert so_cadastra.get("/api/acesso/pedidos").status_code == 403
    assert so_cadastra.post("/api/membros/1/senha").status_code == 403

    so_ve = entrar_como("bia", escopos=["membros:ver"])
    assert so_ve.get("/api/painel/membros").status_code == 200
    r = so_ve.post("/api/membros", json={"nome": "Caio", "usuario": "caio", "cargo_id": 1})
    assert r.status_code == 403


def test_corrigir_e_encerrar_ponto(entrar_como, banco):
    chefe = entrar_como(
        "ana", escopos=["ponto:bater", "ponto:ver_todos", "ponto:encerrar", "ponto:corrigir"]
    )
    soldado = entrar_como("bia")
    soldado.post("/api/ponto/entrada")
    aberto = soldado.get("/api/ponto/atual").json()["aberto"]
    r = chefe.post(f"/api/ponto/{aberto['id']}/encerrar")
    assert r.status_code == 200
    assert r.json()["saida"]
    assert soldado.get("/api/ponto/atual").json() == {"aberto": None}

    registro = soldado.get("/api/ponto").json()["itens"][0]
    nova_entrada = (agora() - timedelta(minutes=30)).isoformat()
    nova_saida = agora().isoformat()
    r = chefe.patch(
        f"/api/ponto/{registro['id']}", json={"entrada": nova_entrada, "saida": nova_saida}
    )
    assert r.status_code == 200, r.text
    assert r.json()["minutos"] >= 29


def test_reativar_e_auditoria(entrar_como):
    lider = entrar_como(
        "ana",
        escopos=[
            "membros:cadastrar",
            "membros:remover",
            "membros:reativar",
            "auditoria:ver",
            "cargos:criar",
        ],
    )
    cargo_id = lider.post("/api/cargos", json={"nome": "Soldado"}).json()["id"]
    novo = lider.post(
        "/api/membros", json={"nome": "Caio", "usuario": "caio", "cargo_id": cargo_id}
    ).json()
    assert lider.delete(f"/api/membros/{novo['id']}").status_code == 204
    desligados = lider.get("/api/painel/desligados").json()["itens"]
    assert desligados[0]["nome"] == "Caio"
    r = lider.post(f"/api/membros/{novo['id']}/reativar", json={"cargo_id": cargo_id})
    assert r.status_code == 200, r.text
    linhas = lider.get("/api/painel/auditoria").json()["itens"]
    acoes = {linha["acao"] for linha in linhas}
    assert "membro.desligar" in acoes
    assert "membro.reativar" in acoes


def test_relatorio_de_ponto(entrar_como, banco):
    ana = entrar_como("ana", escopos=["ponto:bater", "ponto:relatorio"])
    banco.add(Ponto(membro_id=1, entrada=agora() - timedelta(minutes=40), saida=agora()))
    banco.commit()
    r = ana.get("/api/ponto/relatorio")
    assert r.status_code == 200
    assert r.json()["minutos"] >= 39
    assert r.json()["itens"][0]["nome"] == "Ana"
