from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import select

from app.contas.modelos import ESCOPOS, Cargo, Membro
from app.contas.servico import criar_lider
from app.membros.servico import gerar_senha_pelo_terminal
from tests.conftest import SENHA


@pytest.fixture
def lider(banco, visitante):
    criar_lider(banco, "Rhaegon", "rhaegon", SENHA, "Líder")
    visitante.post("/api/sessao", json={"usuario": "rhaegon", "senha": SENHA})
    return visitante


def novo_cargo(navegador, nome="Soldado", escopos=None):
    r = navegador.post("/api/cargos", json={"nome": nome})
    assert r.status_code == 201, r.text
    if escopos is not None:
        r2 = navegador.patch(f"/api/cargos/{r.json()['id']}", json={"escopos": escopos})
        assert r2.status_code == 200, r2.text
    return r.json()["id"]


def cadastrar(navegador, usuario, cargo_id, nome=None):
    corpo = {"nome": nome or usuario.title(), "usuario": usuario, "cargo_id": cargo_id}
    return navegador.post("/api/membros", json=corpo)


def entrar(usuario, senha):
    """Entra com a senha provisória e já troca, como a tela faz."""
    from fastapi.testclient import TestClient

    from app.main import app

    navegador = TestClient(app)
    r = navegador.post("/api/sessao", json={"usuario": usuario, "senha": senha})
    assert r.json()["trocar_senha"] is True
    corpo = {"senha_atual": senha, "senha_nova": SENHA}
    assert navegador.post("/api/sessao/senha", json=corpo).status_code == 204
    return navegador


def com_cargo(lider, usuario, escopos):
    cargo = novo_cargo(lider, f"Cargo de {usuario}", escopos)
    return entrar(usuario, cadastrar(lider, usuario, cargo).json()["senha_provisoria"])


def test_cadastrar_mostra_a_senha_uma_vez(lider, banco):
    cargo = novo_cargo(lider)
    r = cadastrar(lider, " Daemon ", cargo)
    assert r.status_code == 201
    corpo = r.json()
    senha = corpo.pop("senha_provisoria")
    assert len(senha) == 14
    assert corpo["cargo"] == {"id": cargo, "nome": "Soldado", "ordem": 2}
    assert corpo["em_servico"] is False
    itens = lider.get("/api/membros").json()["itens"]
    assert corpo in itens
    assert "usuario" not in str(itens)
    assert "senha" not in str(itens)
    assert senha not in banco.scalar(select(Membro.senha_hash).where(Membro.usuario == "daemon"))
    entrar("daemon", senha)


def test_cadastro_invalido_aponta_o_campo(lider):
    cargo = novo_cargo(lider)
    assert set(cadastrar(lider, "a b", cargo, "X").json()["erro"]["campos"]) == {"nome", "usuario"}
    assert set(cadastrar(lider, "daemon", 999).json()["erro"]["campos"]) == {"cargo_id"}
    assert cadastrar(lider, "daemon", 10**30).status_code == 422
    r = cadastrar(lider, "rhaegon", cargo)
    assert (r.status_code, set(r.json()["erro"]["campos"])) == (422, {"usuario"})


def test_lista_segue_a_hierarquia_e_o_alfabeto(lider):
    cargo = novo_cargo(lider)
    for usuario, nome in (("zed", "Zed"), ("erico", "Érico"), ("ana", "ana")):
        cadastrar(lider, usuario, cargo, nome)
    nomes = [m["nome"] for m in lider.get("/api/membros").json()["itens"]]
    assert nomes == ["Rhaegon", "ana", "Érico", "Zed"]


def test_mudar_cargo_e_remover(lider):
    soldado, capitao = novo_cargo(lider), novo_cargo(lider, "Capitão")
    novo = cadastrar(lider, "daemon", soldado).json()
    daemon = entrar("daemon", novo["senha_provisoria"])
    assert daemon.post("/api/ponto/entrada").status_code == 201
    r = lider.patch(f"/api/membros/{novo['id']}", json={"cargo_id": capitao})
    assert r.json()["cargo"]["nome"] == "Capitão"
    assert r.json()["em_servico"] is True
    assert lider.delete(f"/api/membros/{novo['id']}").status_code == 204
    assert daemon.get("/api/sessao").status_code == 401
    assert lider.delete(f"/api/membros/{novo['id']}").status_code == 404
    assert lider.get("/api/resumo").json() == {"membros": 1, "em_servico": 0}
    # O ponto foi fechado e continua no histórico; o usuário pode ser usado de novo.
    registro = lider.get("/api/ponto?membro_id=todos").json()["itens"][0]
    assert registro["membro"]["nome"] == "Daemon"
    assert registro["saida"]
    assert cadastrar(lider, "daemon", soldado).status_code == 201


def test_a_casa_nunca_fica_sem_lider(lider, banco):
    soldado = novo_cargo(lider)
    eu = lider.get("/api/sessao").json()["membro"]["id"]
    assert lider.delete(f"/api/membros/{eu}").status_code == 409
    assert lider.patch(f"/api/membros/{eu}", json={"cargo_id": soldado}).status_code == 409
    criar_lider(banco, "Visenya", "visenya", SENHA, "x")
    assert lider.patch(f"/api/membros/{eu}", json={"cargo_id": soldado}).status_code == 200


def test_dois_lideres_nao_se_rebaixam_ao_mesmo_tempo(lider, banco):
    soldado = novo_cargo(lider)
    criar_lider(banco, "Visenya", "visenya", SENHA, "x")
    ids = [m["id"] for m in lider.get("/api/membros").json()["itens"]]

    def rebaixar(i):
        return lider.patch(f"/api/membros/{i}", json={"cargo_id": soldado}).status_code

    with ThreadPoolExecutor(2) as varios:
        codigos = list(varios.map(rebaixar, ids))
    # O segundo é recusado por ser o último líder ou por já não ser mais líder.
    assert codigos.count(200) == 1
    lideres = [m for m in lider.get("/api/membros").json()["itens"] if m["cargo"]["ordem"] == 1]
    assert len(lideres) == 1


def test_ninguem_alcanca_um_cargo_acima_do_seu(lider):
    daemon = com_cargo(
        lider,
        "daemon",
        [
            "membros:cadastrar",
            "membros:editar_cargo",
            "membros:remover",
            "cargos:permissoes",
        ],
    )
    eu = daemon.get("/api/sessao").json()["membro"]
    topo = lider.get("/api/sessao").json()["membro"]
    tentativas = [
        cadastrar(daemon, "espiao", topo["cargo"]["id"]),
        daemon.patch(f"/api/membros/{eu['id']}", json={"cargo_id": topo["cargo"]["id"]}),
        daemon.patch(f"/api/membros/{topo['id']}", json={"cargo_id": eu["cargo"]["id"]}),
        daemon.delete(f"/api/membros/{topo['id']}"),
        daemon.patch(f"/api/cargos/{topo['cargo']['id']}", json={"escopos": ["cargos:permissoes"]}),
        # Nem se dá uma permissão que não tem.
        daemon.patch(f"/api/cargos/{eu['cargo']['id']}", json={"escopos": list(ESCOPOS)}),
    ]
    assert [r.status_code for r in tentativas] == [403] * 6


def test_cargos(lider, banco):
    soldado = novo_cargo(lider)
    r = lider.post("/api/cargos", json={"nome": "SOLDADO"})
    assert (r.status_code, set(r.json()["erro"]["campos"])) == (422, {"nome"})
    r = lider.patch(f"/api/cargos/{soldado}", json={"escopos": ["noticias:criar", "ponto:bater"]})
    assert r.json()["escopos"] == ["ponto:bater", "noticias:criar"]
    assert lider.patch(f"/api/cargos/{soldado}", json={"escopos": ["x"]}).status_code == 422
    assert lider.patch("/api/cargos/999", json={"escopos": []}).status_code == 404
    topo = banco.scalar(select(Cargo.id).where(Cargo.ordem == 1))
    assert lider.patch(f"/api/cargos/{topo}", json={"escopos": []}).status_code == 409
    itens = lider.get("/api/cargos").json()["itens"]
    assert [(c["nome"], c["ordem"], c["membros"]) for c in itens] == [
        ("Líder", 1, 1),
        ("Soldado", 2, 0),
    ]


def test_cargos_criados_ao_mesmo_tempo_ganham_ordens_diferentes(lider):
    with ThreadPoolExecutor(5) as varios:
        list(varios.map(lambda i: novo_cargo(lider, f"Cargo {i}"), range(5)))
    ordens = [c["ordem"] for c in lider.get("/api/cargos").json()["itens"]]
    assert ordens == [1, 2, 3, 4, 5, 6]


def test_gerar_senha_para_quem_esqueceu(lider):
    cargo = novo_cargo(lider)
    novo = cadastrar(lider, "daemon", cargo).json()
    daemon = entrar("daemon", novo["senha_provisoria"])
    r = lider.post(f"/api/membros/{novo['id']}/senha")
    assert r.status_code == 200
    assert r.json()["usuario"] == "daemon"
    assert daemon.get("/api/sessao").status_code == 401  # os logins abertos caem
    antiga = daemon.post("/api/sessao", json={"usuario": "daemon", "senha": SENHA})
    assert antiga.status_code == 401
    senha = r.json()["senha_provisoria"]
    r = daemon.post("/api/sessao", json={"usuario": "daemon", "senha": senha})
    assert r.json()["trocar_senha"] is True

    eu = lider.get("/api/sessao").json()["membro"]["id"]
    assert lider.post(f"/api/membros/{eu}/senha").status_code == 409
    assert lider.post("/api/membros/999/senha").status_code == 404


def test_senha_de_quem_esta_acima_nao_se_gera(lider):
    daemon = com_cargo(lider, "daemon", ["membros:resetar_senha"])
    topo = lider.get("/api/sessao").json()["membro"]["id"]
    assert daemon.post(f"/api/membros/{topo}/senha").status_code == 403
    assert lider.get("/api/sessao").status_code == 200


def test_lider_recupera_a_senha_pelo_terminal(lider, banco):
    senha = gerar_senha_pelo_terminal(banco, "rhaegon")
    assert lider.get("/api/sessao").status_code == 401
    r = lider.post("/api/sessao", json={"usuario": "rhaegon", "senha": senha})
    assert r.json()["trocar_senha"] is True


def test_renomear_cargo(lider):
    soldado, capitao = novo_cargo(lider), novo_cargo(lider, "Capitão")
    r = lider.patch(f"/api/cargos/{soldado}", json={"nome": " Lanceiro "})
    assert (r.json()["nome"], r.json()["escopos"]) == ("Lanceiro", ["ponto:bater"])
    r = lider.patch(f"/api/cargos/{capitao}", json={"nome": "lanceiro"})
    assert (r.status_code, set(r.json()["erro"]["campos"])) == (422, {"nome"})
    assert lider.patch(f"/api/cargos/{capitao}", json={}).status_code == 422
    topo = lider.get("/api/cargos").json()["itens"][0]["id"]
    assert lider.patch(f"/api/cargos/{topo}", json={"nome": "Rei"}).status_code == 200


def ordem(navegador):
    return [c["id"] for c in navegador.get("/api/cargos").json()["itens"]]


def test_reordenar_cargos(lider):
    a, b, c = (novo_cargo(lider, n) for n in ("Aa", "Bb", "Cc"))
    topo = ordem(lider)[0]

    def ordenar(navegador, *ids):
        return navegador.put("/api/cargos/ordem", json={"ids": ids}).status_code

    assert ordenar(lider, topo, c, a, b) == 204
    assert ordem(lider) == [topo, c, a, b]
    assert [x["ordem"] for x in lider.get("/api/cargos").json()["itens"]] == [1, 2, 3, 4]
    assert ordenar(lider, a, topo, b, c) == 403  # o primeiro não sai do lugar
    assert ordenar(lider, topo, a, b) == 409  # faltou um
    assert ordenar(lider, topo, a, a, b) == 409  # repetido

    lider.patch(f"/api/cargos/{a}", json={"escopos": ["cargos:ordenar"]})
    senha = cadastrar(lider, "daemon", a).json()["senha_provisoria"]
    daemon = entrar("daemon", senha)
    assert ordenar(daemon, topo, a, c, b) == 403  # não passa à frente de quem está acima
    assert ordenar(daemon, topo, c, b, a) == 403


def test_ordenar_as_pessoas_de_um_cargo(lider):
    a, b = novo_cargo(lider, "Aa"), novo_cargo(lider, "Bb")
    ana, bia, caio = (cadastrar(lider, u, a).json()["id"] for u in ("ana", "bia", "caio"))
    davi = cadastrar(lider, "davi", b).json()["id"]

    def ordenar(navegador, cargo, *ids):
        r = navegador.put(f"/api/cargos/{cargo}/membros/ordem", json={"ids": ids})
        return r.status_code

    def pessoas():
        return [m["id"] for m in lider.get("/api/membros").json()["itens"]][1:]

    assert pessoas() == [ana, bia, caio, davi]  # sem ordem escolhida, vale o nome
    assert ordenar(lider, a, caio, ana, bia) == 204
    assert pessoas() == [caio, ana, bia, davi]
    assert ordenar(lider, a, caio, ana) == 409  # faltou uma pessoa
    assert ordenar(lider, a, caio, ana, ana) == 409  # repetida
    assert ordenar(lider, a, caio, ana, davi) == 409  # é de outro cargo
    assert ordenar(lider, 999, ana) == 404
    assert pessoas() == [caio, ana, bia, davi]

    # Quem chega vai para o fim, mesmo com nome que viria antes; quem sai não faz falta.
    abel = cadastrar(lider, "abel", a).json()["id"]
    assert pessoas() == [caio, ana, bia, abel, davi]
    lider.patch(f"/api/membros/{caio}", json={"cargo_id": b})
    assert ordenar(lider, b, davi, caio) == 204
    lider.patch(f"/api/membros/{caio}", json={"cargo_id": a})
    assert pessoas() == [ana, bia, abel, caio, davi]  # não guarda o lugar antigo
    lider.delete(f"/api/membros/{bia}")
    assert ordenar(lider, a, caio, abel, ana) == 204
    assert pessoas() == [caio, abel, ana, davi]


def test_ordenar_pessoas_segue_a_hierarquia(lider, visitante):
    a = novo_cargo(lider, "Aa")
    ana = cadastrar(lider, "ana", a).json()["id"]
    capitao = com_cargo(lider, "daemon", ["cargos:ordenar"])
    soldado = com_cargo(lider, "elaena", ["ponto:bater"])
    meu = next(c["id"] for c in lider.get("/api/cargos").json()["itens"] if "daemon" in c["nome"])
    eu = next(m["id"] for m in lider.get("/api/membros").json()["itens"] if m["nome"] == "Daemon")

    def ordenar(navegador, cargo, *ids):
        r = navegador.put(f"/api/cargos/{cargo}/membros/ordem", json={"ids": ids})
        return r.status_code

    assert ordenar(capitao, a, ana) == 403  # acima do cargo dele
    assert ordenar(capitao, meu, eu) == 204  # o próprio cargo pode
    assert ordenar(soldado, a, ana) == 403  # sem a permissão
    visitante.cookies.clear()
    assert ordenar(visitante, a, ana) == 401


def test_apagar_cargo(lider):
    a, b, c = (novo_cargo(lider, n) for n in ("Aa", "Bb", "Cc"))
    topo = ordem(lider)[0]
    daemon = cadastrar(lider, "daemon", b).json()
    assert lider.delete(f"/api/cargos/{b}").status_code == 409
    # Depois que a pessoa sai, o cargo pode ser apagado e o histórico dela continua.
    navegador = entrar("daemon", daemon["senha_provisoria"])
    navegador.post("/api/ponto/entrada")
    lider.delete(f"/api/membros/{daemon['id']}")
    assert lider.delete(f"/api/cargos/{b}").status_code == 204
    itens = lider.get("/api/cargos").json()["itens"]
    assert [(x["id"], x["ordem"]) for x in itens] == [(topo, 1), (a, 2), (c, 3)]
    registros = lider.get("/api/ponto?membro_id=todos").json()["itens"]
    assert registros[0]["membro"]["nome"] == "Daemon"
    assert lider.delete(f"/api/cargos/{topo}").status_code == 403
    assert lider.delete(f"/api/cargos/{b}").status_code == 404


def test_cadastrar_enquanto_apagam_o_cargo(lider):
    cargo = novo_cargo(lider)
    with ThreadPoolExecutor(2) as varios:
        apagar = varios.submit(lambda: lider.delete(f"/api/cargos/{cargo}").status_code)
        criar = varios.submit(lambda: cadastrar(lider, "daemon", cargo).status_code)
    assert (apagar.result(), criar.result()) in {(204, 422), (409, 201)}
