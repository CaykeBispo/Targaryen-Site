from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from sqlalchemy import select, text, update
from sqlalchemy.exc import IntegrityError

from app.banco import CriarSessao, agora
from app.contas.modelos import ESCOPOS, Cargo, Membro, Sessao
from app.contas.servico import criar_lider
from app.erros import ErroApp
from tests.conftest import SENHA


def entrar(navegador, usuario="ana", senha=SENHA, **resto):
    return navegador.post("/api/sessao", json={"usuario": usuario, "senha": senha}, **resto)


def test_entrar_devolve_o_formato_do_contrato(visitante, cadastrar):
    cadastrar("ana", escopos=["ponto:bater", "noticias:publicar"])
    r = entrar(visitante, " ANA ")
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["membro"].pop("desde")
    assert corpo == {
        "membro": {
            "id": 1,
            "nome": "Ana",
            "cargo": {"id": 2, "nome": "Cargo 2", "ordem": 2},
            "em_servico": False,
            "exercito": None,
        },
        "escopos": ["ponto:bater", "noticias:publicar"],
        "trocar_senha": False,
    }
    cookie = r.headers["set-cookie"]
    assert "HttpOnly" in cookie
    assert "samesite=lax" in cookie.lower()
    assert visitante.get("/api/sessao").json()["membro"]["nome"] == "Ana"


def test_sem_sessao_recebe_401(visitante):
    r = visitante.get("/api/sessao")
    assert (r.status_code, r.json()["erro"]["codigo"]) == (401, "NAO_AUTENTICADO")
    visitante.cookies.set("sessao", "inventado")
    assert visitante.get("/api/sessao").status_code == 401


def test_login_errado_nao_revela_se_o_usuario_existe(visitante, cadastrar):
    cadastrar("ana")
    respostas = [entrar(visitante, u, "errada") for u in ("ana", "ninguem")]
    assert [r.status_code for r in respostas] == [401, 401]
    assert respostas[0].json() == respostas[1].json()


def test_dados_invalidos_respondem_em_portugues(visitante):
    r = visitante.post("/api/sessao", json={"usuario": "ana", "papel": "x"})
    assert r.status_code == 422
    assert r.json()["erro"]["campos"] == {
        "senha": "Campo obrigatório",
        "papel": "Campo não aceito",
    }
    assert entrar(visitante, "a\0na").status_code == 422
    r = visitante.post("/api/sessao", content="{x", headers={"Content-Type": "application/json"})
    assert (r.status_code, r.json()["erro"]["codigo"]) == (400, "JSON_INVALIDO")


def test_banco_guarda_so_resumos(entrar_como, banco):
    ana = entrar_como("ana")
    assert banco.scalar(select(Membro.senha_hash)).startswith("$argon2")
    assert banco.scalar(select(Sessao.codigo_hash)) != ana.cookies["sessao"]


def test_limite_de_tentativas_vale_com_pedidos_simultaneos(visitante):
    with ThreadPoolExecutor(6) as varios:
        codigos = list(varios.map(lambda _: entrar(visitante).status_code, range(12)))
    assert sorted(codigos) == [401] * 8 + [429] * 4
    assert int(entrar(visitante).headers["retry-after"]) == 900


def test_sair_encerra_no_servidor(entrar_como, visitante):
    ana = entrar_como("ana")
    visitante.cookies.set("sessao", ana.cookies["sessao"])
    assert visitante.get("/api/sessao").status_code == 200
    assert ana.delete("/api/sessao").status_code == 204
    assert visitante.get("/api/sessao").status_code == 401
    assert ana.delete("/api/sessao").status_code == 204  # repetir não dá erro


@pytest.mark.parametrize(
    ("falta", "status", "renova"),
    [
        (timedelta(days=-1), 401, False),
        (timedelta(days=2), 200, True),
        (timedelta(days=13), 200, False),
    ],
)
def test_sessao_vence_e_renova(entrar_como, banco, falta, status, renova):
    ana = entrar_como("ana")
    banco.execute(update(Sessao).values(expira_em=agora() + falta))
    banco.commit()
    r = ana.get("/api/sessao")
    assert (r.status_code, "set-cookie" in r.headers) == (status, renova)


def test_membro_desligado_perde_o_acesso_na_hora(entrar_como, visitante, banco):
    ana = entrar_como("ana")
    banco.execute(update(Membro).values(desligado_em=agora()))
    banco.commit()
    assert ana.get("/api/sessao").status_code == 401
    assert entrar(visitante).status_code == 401


def test_outro_site_nao_usa_o_login(entrar_como):
    ana = entrar_como("ana")
    r = ana.delete("/api/sessao", headers={"Origin": "https://malicioso.example"})
    assert (r.status_code, r.json()["erro"]["codigo"]) == (403, "ORIGEM_RECUSADA")
    assert ana.get("/api/sessao").status_code == 200
    r = ana.delete("/api/sessao", headers={"Origin": "http://testserver"})
    assert r.status_code == 204


def test_trocar_a_senha_provisoria(entrar_como, visitante):
    ana = entrar_como("ana", provisoria=True)
    visitante.cookies.set("sessao", ana.cookies["sessao"])
    assert ana.get("/api/sessao").json()["trocar_senha"] is True

    def trocar(atual, nova):
        return ana.post("/api/sessao/senha", json={"senha_atual": atual, "senha_nova": nova})

    assert set(trocar("errada", "outra-senha-boa").json()["erro"]["campos"]) == {"senha_atual"}
    assert set(trocar(SENHA, "curta").json()["erro"]["campos"]) == {"senha_nova"}
    assert set(trocar(SENHA, SENHA).json()["erro"]["campos"]) == {"senha_nova"}
    assert trocar(SENHA, "outra-senha-boa").status_code == 204

    assert ana.get("/api/sessao").json()["trocar_senha"] is False
    assert visitante.get("/api/sessao").status_code == 401  # os outros aparelhos caem
    visitante.cookies.clear()
    assert entrar(visitante).status_code == 401
    assert entrar(visitante, senha="outra-senha-boa").status_code == 200


def test_criar_lider(banco, visitante):
    criar_lider(banco, "Rhaegon", "rhaegon", SENHA, "Líder da Casa")
    criar_lider(banco, "Visenya", "visenya", SENHA, "Ignorado, o cargo já existe")
    assert [c.nome for c in banco.scalars(select(Cargo))] == ["Líder da Casa"]
    assert entrar(visitante, "visenya").json()["escopos"] == list(ESCOPOS)
    with pytest.raises(ErroApp, match="Já existe"):
        criar_lider(banco, "Outro", "rhaegon", SENHA, "x")


@pytest.mark.parametrize(
    ("comando", "regra"),
    [
        ("UPDATE cargo SET escopos = '{}' WHERE ordem = 1", "primeiro_gerencia"),
        ("UPDATE cargo SET escopos = '{inventado}' WHERE ordem = 2", "escopos_conhecidos"),
        ("UPDATE cargo SET nome = 'TOPO' WHERE ordem = 2", "uq_cargo_nome"),
        ("UPDATE membro SET usuario = 'Com Espaço'", "usuario_formato"),
        (
            "INSERT INTO membro (nome, usuario, senha_hash, cargo_id) VALUES ('X', 'ana', 'x', 1)",
            "uq_membro_usuario_ativo",
        ),
    ],
)
def test_o_banco_recusa_o_que_nao_pode(cadastrar, comando, regra):
    cadastrar("ana")
    with CriarSessao() as b, pytest.raises(IntegrityError, match=regra):
        b.execute(text(comando))


def test_toda_tabela_tem_rls(banco):
    # Sem RLS, a API do Supabase poderia entregar a tabela a qualquer pessoa.
    abertas = banco.scalars(
        text(
            "SELECT relname FROM pg_class WHERE relkind = 'r' "
            "AND relnamespace = 'public'::regnamespace AND NOT relrowsecurity"
        )
    ).all()
    assert abertas == []
