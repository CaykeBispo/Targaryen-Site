from datetime import timedelta

import pytest
from sqlalchemy import select, update

from app.acesso.modelos import PedidoAcesso
from app.banco import agora
from app.contas.modelos import Membro
from tests.conftest import SENHA

SENHA_NOVA = "senha-do-juramento"


def consultar(navegador, nome):
    return navegador.post("/api/acesso/consultar", json={"nome": nome})


def pedir(navegador, **resto):
    corpo = {
        "nome_rp": "Aemon",
        "discord": "aemon.targ",
        "senha": SENHA_NOVA,
        "exercito": "targaryen",
        "juramento": True,
        **resto,
    }
    return navegador.post("/api/acesso/pedidos", json=corpo)


def test_consultar_reconhece_membro_pelo_nome_e_pelo_usuario(entrar_como, visitante):
    entrar_como("ana")
    assert consultar(visitante, " ANA ").json()["situacao"] == "membro"
    assert consultar(visitante, "Ana").json()["situacao"] == "membro"
    r = consultar(visitante, "ninguem")
    assert r.json() == {
        "situacao": "desconhecido",
        "nome_rp": None,
        "exercito": None,
        "motivo": None,
        "pode_pedir": True,
    }
    assert "discord" not in r.text
    assert "senha" not in r.text


def test_pedido_fica_pendente_e_nao_vira_membro(visitante, banco, cadastrar):
    cadastrar("ana", escopos=["pedidos:ver", "pedidos:liberar"])
    r = pedir(visitante)
    assert r.status_code == 201
    assert r.json()["status"] == "pendente"
    assert consultar(visitante, "aemon").json()["situacao"] == "pendente"
    assert (
        visitante.post("/api/sessao", json={"usuario": "aemon", "senha": SENHA_NOVA}).status_code
        == 401
    )
    assert banco.scalar(select(Membro).where(Membro.nome == "Aemon")) is None
    assert banco.scalar(select(PedidoAcesso.senha_hash)).startswith("$argon2")
    assert [m["nome"] for m in visitante.get("/api/membros").json()["itens"]] == ["Ana"]


def test_pedido_recusa_nome_e_discord_repetidos(visitante, cadastrar):
    cadastrar("ana")
    assert pedir(visitante, nome_rp="Ana").json()["erro"]["campos"]["nome_rp"]
    assert pedir(visitante).status_code == 201
    assert pedir(visitante, discord="outro.nome").json()["erro"]["campos"]["nome_rp"]
    assert pedir(visitante, nome_rp="Rhaena").json()["erro"]["campos"]["discord"]
    assert pedir(visitante, nome_rp="Rhaena", discord="rhaena", juramento=False).status_code == 422


def test_liberar_cria_membro_com_a_senha_do_pedido(entrar_como, visitante):
    admin = entrar_como(
        "ana",
        escopos=["pedidos:ver", "pedidos:liberar", "membros:ver", "membros:editar_grupo"],
    )
    pedido = pedir(visitante, exercito="mantos_dourados").json()
    lista = admin.get("/api/acesso/pedidos").json()["itens"]
    assert lista[0]["discord"] == "aemon.targ"
    r = admin.post(f"/api/acesso/pedidos/{pedido['id']}/liberar", json={})
    assert r.status_code == 200
    assert r.json()["nome"] == "Aemon"
    assert r.json()["exercito"] == "mantos_dourados"
    assert "discord" not in r.json()
    publico = visitante.get("/api/membros").json()["itens"]
    assert any(m["nome"] == "Aemon" and m["exercito"] == "mantos_dourados" for m in publico)
    assert all("discord" not in m for m in publico)
    entra = visitante.post("/api/sessao", json={"usuario": "Aemon", "senha": SENHA_NOVA})
    assert entra.status_code == 200
    assert entra.json()["membro"]["exercito"] == "mantos_dourados"
    assert entra.json()["trocar_senha"] is False
    painel = admin.get("/api/painel/membros").json()["itens"]
    aemon = next(m for m in painel if m["nome"] == "Aemon")
    assert aemon["discord"] == "aemon.targ"
    assert aemon["origem"] == "pedido_acesso"


def test_recusar_mostra_motivo_e_segura_novo_pedido(entrar_como, visitante, banco):
    admin = entrar_como("ana", escopos=["pedidos:recusar"])
    pedido = pedir(visitante).json()
    r = admin.post(
        f"/api/acesso/pedidos/{pedido['id']}/recusar",
        json={"motivo": "A casa ainda não o conhece."},
    )
    assert r.status_code == 200
    consulta = consultar(visitante, "Aemon").json()
    assert consulta["situacao"] == "recusado"
    assert consulta["motivo"] == "A casa ainda não o conhece."
    assert consulta["pode_pedir"] is False
    assert pedir(visitante).status_code == 409
    banco.execute(update(PedidoAcesso).values(analisado_em=agora() - timedelta(hours=25)))
    banco.commit()
    assert consultar(visitante, "Aemon").json()["pode_pedir"] is True
    assert pedir(visitante, discord="aemon.novo").status_code == 201


def test_login_antigo_continua_e_exercito_pode_ser_definido(entrar_como):
    ana = entrar_como("ana", escopos=["membros:editar_grupo"])
    assert ana.get("/api/sessao").json()["membro"]["exercito"] is None
    r = ana.patch("/api/membros/1/exercito", json={"exercito": "targaryen"})
    assert r.status_code == 200
    assert r.json()["exercito"] == "targaryen"
    assert ana.post("/api/sessao", json={"usuario": "ana", "senha": SENHA}).status_code == 200


def test_pedido_pendente_aparece_na_visao_geral(entrar_como, visitante):
    admin = entrar_como("ana", escopos=["pedidos:ver"])
    pedir(visitante)
    assert admin.get("/api/painel/resumo").json()["pedidos_pendentes"] == 1


@pytest.mark.parametrize(
    ("grupo", "cargo"),
    [("mantos_brancos", "Recruta dos Mantos Brancos"), ("nobres", "Nobre")],
)
def test_cada_grupo_entra_com_o_cargo_proprio(entrar_como, visitante, grupo, cargo):
    admin = entrar_como("ana", escopos=["pedidos:liberar"])
    pedido = pedir(visitante, exercito=grupo).json()
    r = admin.post(f"/api/acesso/pedidos/{pedido['id']}/liberar", json={})
    assert r.status_code == 200, r.text
    assert r.json()["exercito"] == grupo
    assert r.json()["cargo"]["nome"] == cargo
    assert pedir(visitante, nome_rp="Outro", discord="outro", exercito="stark").status_code == 422
