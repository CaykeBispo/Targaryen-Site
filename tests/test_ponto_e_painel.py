from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, time, timedelta

import pytest
from sqlalchemy import select, update

from app.banco import FUSO, agora
from app.contas.modelos import ESCOPOS, Membro
from app.formularios.modelos import Resposta
from app.ponto.modelos import Ponto


def test_entrar_e_sair_de_servico(entrar_como, banco):
    ana = entrar_como("ana")
    assert ana.get("/api/ponto/atual").json() == {"aberto": None}
    assert ana.post("/api/ponto/saida").status_code == 409
    entrada = ana.post("/api/ponto/entrada")
    assert entrada.status_code == 201
    assert ana.get("/api/ponto/atual").json() == {"aberto": entrada.json()}
    assert ana.get("/api/sessao").json()["membro"]["em_servico"] is True
    assert ana.post("/api/ponto/entrada").status_code == 409

    banco.execute(update(Ponto).values(entrada=agora() - timedelta(minutes=88)))
    banco.commit()
    saida = ana.post("/api/ponto/saida").json()
    assert saida["minutos"] == 88
    itens = ana.get("/api/ponto").json()["itens"]
    assert [(i["id"], i["minutos"], i["membro"]["nome"]) for i in itens] == [
        (saida["id"], 88, "Ana")
    ]


def test_em_servico_vale_so_para_quem_bateu_ponto(entrar_como):
    ana, bia = entrar_como("ana"), entrar_como("bia")
    ana.post("/api/ponto/entrada")
    itens = ana.get("/api/membros").json()["itens"]
    assert {m["nome"]: m["em_servico"] for m in itens} == {"Ana": True, "Bia": False}
    assert bia.get("/api/sessao").json()["membro"]["em_servico"] is False


@pytest.mark.parametrize(("acao", "certo"), [("entrada", 201), ("saida", 200)])
def test_cliques_simultaneos_contam_uma_vez(entrar_como, acao, certo):
    ana = entrar_como("ana")
    if acao == "saida":
        ana.post("/api/ponto/entrada")
    with ThreadPoolExecutor(5) as varios:
        codigos = list(varios.map(lambda _: ana.post(f"/api/ponto/{acao}").status_code, range(5)))
    assert sorted(codigos) == [certo] + [409] * 4


def test_ponto_dos_outros_pede_permissao(entrar_como):
    ana = entrar_como("ana")
    bia = entrar_como("bia", escopos=["ponto:bater", "ponto:ver_todos"])
    ana.post("/api/ponto/entrada")
    ids = [n.get("/api/sessao").json()["membro"]["id"] for n in (ana, bia)]
    assert ana.get(f"/api/ponto?membro_id={ids[0]}").status_code == 200
    assert ana.get(f"/api/ponto?membro_id={ids[1]}").status_code == 403
    assert ana.get("/api/ponto?membro_id=todos").status_code == 403
    assert ana.get("/api/ponto?membro_id=abc").status_code == 422
    assert len(bia.get(f"/api/ponto?membro_id={ids[0]}").json()["itens"]) == 1
    assert len(bia.get("/api/ponto?membro_id=todos").json()["itens"]) == 1
    assert bia.get("/api/ponto").json()["itens"] == []


def test_visao_geral(entrar_como, banco):
    ana = entrar_como("ana", escopos=ESCOPOS)
    bia = entrar_como("bia")
    ana_id, bia_id = banco.scalars(select(Membro.id).order_by(Membro.id)).all()
    hoje = datetime.combine(agora().astimezone(FUSO).date(), time(), FUSO)
    ontem_tarde = hoje - timedelta(minutes=30)  # 23h30 de ontem em Brasília, já hoje em UTC

    def ponto(membro_id, entrada, minutos):
        saida = entrada + timedelta(minutes=minutos)
        return Ponto(membro_id=membro_id, entrada=entrada, saida=saida)

    banco.add_all(
        [
            ponto(ana_id, ontem_tarde, 60),
            ponto(bia_id, hoje - timedelta(days=1), 30),
            ponto(ana_id, hoje - timedelta(days=6), 10),
            ponto(ana_id, hoje - timedelta(days=7), 500),
            Resposta(formulario_codigo="x", formulario_titulo="X", campos=[]),
        ]
    )
    banco.execute(update(Membro).where(Membro.id == ana_id).values(desde=hoje - timedelta(weeks=3)))
    banco.commit()
    bia.post("/api/ponto/entrada")

    r = ana.get("/api/painel/resumo").json()
    assert (r["membros"], r["respostas_pendentes"]) == (2, 1)
    assert [(m["nome"], m["cargo"]) for m in r["em_servico"]] == [("Bia", "Cargo 3")]
    dias = [(d["minutos"], d["membros"]) for d in r["servico_por_dia"]]
    assert len(dias) == 7
    assert (dias[0], dias[5], dias[6][1]) == ((10, 1), (90, 2), 1)
    assert r["minutos_semana"] == sum(m for m, _ in dias)
    assert datetime.fromisoformat(r["servico_por_dia"][-1]["dia"]) == hoje
    assert r["membros_por_cargo"] == [
        {"cargo": "Topo", "total": 0},
        {"cargo": "Cargo 2", "total": 1},
        {"cargo": "Cargo 3", "total": 1},
    ]
    assert [s["total"] for s in r["membros_por_semana"]] == [0, 0, 0, 0, 1, 1, 1, 2]
    assert bia.get("/api/painel/resumo").json()["respostas_pendentes"] is None
    assert bia.get("/api/painel/resumo").json()["pedidos_pendentes"] is None
    assert bia.get("/api/resumo").json() == {"membros": 2, "em_servico": 1}
