import pytest
from sqlalchemy import select, text, update

from app.contas.modelos import Cargo, Membro
from app.estrategias.modelos import Estrategia

CRIA = ["ponto:bater", "estrategias:criar"]


def plano(**resto):
    return {
        "pecas": [
            {"id": "a1", "grupo": "exercito", "nome": "Vanguarda", "homens": 200},
            {"id": "i1", "grupo": "inimigos", "casa": "lannister"},
        ],
        "momentos": [
            {"id": "m1", "posicoes": {"a1": {"x": 800, "y": 700}, "i1": {"x": 800, "y": 100}}},
            {
                "id": "m2",
                "titulo": "Avanço",
                "posicoes": {"a1": {"x": 800, "y": 400, "caminho": [[700, 600], [760, 500]]}},
                "desenhos": [{"id": "d1", "tipo": "seta", "pontos": [[1, 2], [3, 4]]}],
            },
        ],
        **resto,
    }


def estrategia(publico=("todos",), **resto):
    return {"nome": "Vau do rio", "publico": list(publico), "plano": plano(), **resto}


def por_no_exercito(banco, nome, exercito):
    banco.execute(update(Membro).where(Membro.usuario == nome).values(exercito=exercito))
    banco.commit()


def nomes(navegador):
    return [e["nome"] for e in navegador.get("/api/estrategias").json()["itens"]]


def test_criar_ler_corrigir_e_apagar(entrar_como):
    ana = entrar_como("ana", escopos=CRIA)
    r = ana.post("/api/estrategias", json=estrategia(descricao=" Pelo rio. "))
    assert r.status_code == 201, r.text
    criada = r.json()
    assert (criada["autor"], criada["descricao"], criada["versao"]) == ("Ana", "Pelo rio.", 1)
    assert criada["pode_editar"] is True
    assert criada["plano"]["momentos"][1]["posicoes"]["a1"]["caminho"] == [[700, 600], [760, 500]]
    assert criada["plano"]["campo"]["luz"] == "dia"
    endereco = f"/api/estrategias/{criada['id']}"
    assert ana.get(endereco).json() == criada

    item = ana.get("/api/estrategias").json()["itens"][0]
    assert "plano" not in item
    assert item == {c: v for c, v in criada.items() if c not in {"plano", "versao"}}

    r = ana.patch(endereco, json=estrategia(nome="Outro nome", versao=1))
    assert (r.json()["nome"], r.json()["versao"]) == ("Outro nome", 2)
    assert r.json()["criada_em"] == criada["criada_em"]
    assert ana.delete(endereco).status_code == 204
    assert ana.get(endereco).status_code == 404


def test_cada_grupo_ve_so_o_que_e_dele(entrar_como, banco):
    lider = entrar_como("lider", escopos=CRIA)
    bia, caio, davi, eva, gil = (entrar_como(n) for n in ("bia", "caio", "davi", "eva", "gil"))
    por_no_exercito(banco, "bia", "targaryen")
    por_no_exercito(banco, "caio", "mantos_dourados")
    por_no_exercito(banco, "davi", "mantos_brancos")
    por_no_exercito(banco, "gil", "nobres")
    ids = {}
    for nome, publico in {
        "Casa": ["todos", "targaryen"],
        "Exército": ["targaryen"],
        "Dourados": ["mantos_dourados"],
        "Brancos e exército": ["mantos_brancos", "targaryen"],
        "Nobreza": ["nobres"],
        "Rascunho": [],
    }.items():
        r = lider.post("/api/estrategias", json=estrategia(publico, nome=nome))
        ids[nome] = r.json()["id"]
    assert len(nomes(lider)) == 6
    assert nomes(gil) == ["Nobreza", "Casa"]
    assert nomes(bia) == ["Brancos e exército", "Exército", "Casa"]
    assert nomes(caio) == ["Dourados", "Casa"]
    assert nomes(davi) == ["Brancos e exército", "Casa"]
    assert nomes(eva) == ["Casa"]  # sem exército definido

    # Trocar o número no endereço não abre o plano de outro grupo.
    assert caio.get(f"/api/estrategias/{ids['Dourados']}").status_code == 200
    for nome in ("Exército", "Brancos e exército", "Rascunho"):
        assert caio.get(f"/api/estrategias/{ids[nome]}").status_code == 404
    assert caio.get(f"/api/estrategias/{ids['Dourados']}").json()["pode_editar"] is False


def test_so_o_autor_ou_um_cargo_acima_mexe(entrar_como):
    # Cada membro entra em um cargo abaixo do anterior.
    chefe = entrar_como("chefe", escopos=CRIA)
    ana = entrar_como("ana", escopos=CRIA)
    bia = entrar_como("bia", escopos=CRIA)
    sem = entrar_como("sem")
    alvo = f"/api/estrategias/{ana.post('/api/estrategias', json=estrategia()).json()['id']}"

    for navegador in (bia, sem):
        assert navegador.get(alvo).json()["pode_editar"] is False
        assert navegador.patch(alvo, json=estrategia(versao=1)).status_code == 403
        assert navegador.delete(alvo).status_code == 403
    assert sem.post("/api/estrategias", json=estrategia()).status_code == 403

    assert chefe.get(alvo).json()["pode_editar"] is True
    # Se virasse rascunho, quem corrigiu deixaria de ver a estratégia.
    assert chefe.patch(alvo, json=estrategia([], versao=1)).status_code == 409
    r = chefe.patch(alvo, json=estrategia(["mantos_brancos"], versao=1))
    assert (r.status_code, r.json()["autor"]) == (200, "Ana")
    # O cargo acima vê mesmo sem ser do grupo; o de baixo não.
    assert nomes(chefe) == ["Vau do rio"]
    assert nomes(bia) == []


def test_rascunho_e_so_do_autor(entrar_como, banco):
    ana = entrar_como("ana", escopos=CRIA)
    chefe = entrar_como("chefe", escopos=CRIA)
    topo = banco.scalar(select(Cargo).where(Cargo.ordem == 1))
    topo.escopos = [*topo.escopos, "estrategias:criar"]
    banco.execute(update(Membro).where(Membro.usuario == "chefe").values(cargo_id=topo.id))
    banco.commit()
    alvo = f"/api/estrategias/{ana.post('/api/estrategias', json=estrategia([])).json()['id']}"
    assert chefe.get(alvo).status_code == 404
    assert chefe.delete(alvo).status_code == 404
    assert ana.patch(alvo, json=estrategia(versao=1)).status_code == 200
    assert chefe.get(alvo).json()["pode_editar"] is True


def test_quem_salva_por_ultimo_nao_apaga_o_trabalho_do_outro(entrar_como):
    ana = entrar_como("ana", escopos=CRIA)
    alvo = f"/api/estrategias/{ana.post('/api/estrategias', json=estrategia()).json()['id']}"
    assert ana.patch(alvo, json=estrategia(nome="Primeira", versao=1)).status_code == 200
    r = ana.patch(alvo, json=estrategia(nome="Segunda", versao=1))
    assert (r.status_code, r.json()["erro"]["codigo"]) == (409, "CONFLITO")
    assert ana.get(alvo).json()["nome"] == "Primeira"


def com(mudanca):
    corpo = plano()
    mudanca(corpo)
    return corpo


@pytest.mark.parametrize(
    "errado",
    [
        com(lambda p: p.update(momentos=[])),
        com(lambda p: p["pecas"].append(p["pecas"][0])),
        com(lambda p: p["pecas"][0].update(casa="tully")),
        com(lambda p: p["pecas"][1].update(casa=None)),
        com(lambda p: p["pecas"][1].update(casa="stark")),
        com(lambda p: p["momentos"][0]["posicoes"].update(zz={"x": 1, "y": 1})),
        com(lambda p: p["momentos"][0]["posicoes"]["a1"].update(x=1601)),
        com(lambda p: p["momentos"][0]["posicoes"]["a1"].update(caminho=[[1, 1]] * 25)),
        com(lambda p: p["momentos"][0].update(duracao=99)),
        com(lambda p: p["momentos"][1].update(id="m1")),
        com(lambda p: p.update(extra=1)),
    ],
)
def test_plano_errado_e_recusado(entrar_como, errado):
    ana = entrar_como("ana", escopos=CRIA)
    r = ana.post("/api/estrategias", json=estrategia(plano=errado))
    assert (r.status_code, r.json()["erro"]["codigo"]) == (422, "VALIDACAO")


def test_nome_e_publico_errados(entrar_como):
    ana = entrar_como("ana", escopos=CRIA)
    r = ana.post("/api/estrategias", json=estrategia(["stark"], nome="x"))
    assert set(r.json()["erro"]["campos"]) == {"nome", "publico.0"}


def test_a_maior_estrategia_cabe_no_limite_de_envio(entrar_como):
    pecas = [{"id": f"peca{n}", "grupo": "nobres", "nome": "n" * 30} for n in range(60)]
    posicao = {"x": 1600, "y": 900, "giro": 359, "formacao": "muralha", "situacao": "escondido"}
    posicao |= {"caminho": [[1600, 900]] * 24, "espera": 12.5}
    desenho = {"id": "d", "tipo": "seta", "pontos": [[1600, 900]] * 24, "texto": "t" * 60}
    momentos = [
        {
            "id": f"momento{n}",
            "narracao": "ã" * 400,
            "posicoes": {p["id"]: posicao for p in pecas},
            "desenhos": [desenho] * 30,
        }
        for n in range(20)
    ]
    ana = entrar_como("ana", escopos=CRIA)
    r = ana.post("/api/estrategias", json=estrategia(plano={"pecas": pecas, "momentos": momentos}))
    assert r.status_code == 201, r.text[:300]


def test_banco_recusa_publico_desconhecido(entrar_como, banco):
    ana = entrar_como("ana", escopos=CRIA)
    ana.post("/api/estrategias", json=estrategia())
    with pytest.raises(Exception, match="publico_conhecido"):
        banco.execute(text("UPDATE estrategia SET publico = '{inventado}'"))
    banco.rollback()
    assert banco.scalar(select(Estrategia.publico)) == ["todos"]


def test_migracao_da_a_permissao_nova_ao_primeiro_cargo(tabelas):
    """Ninguém dá uma permissão que não tem: sem dono, ela nunca poderia ser liberada."""
    from alembic import command
    from alembic.config import Config

    from app.banco import motor
    from tests.conftest import RAIZ

    ajustes = Config(RAIZ / "alembic.ini")
    with motor.begin() as c:
        c.execute(text("TRUNCATE cargo RESTART IDENTITY CASCADE"))
    command.downgrade(ajustes, "7c1a9e2b4d10")
    try:
        with motor.begin() as c:
            c.execute(
                text(
                    "INSERT INTO cargo (nome, ordem, escopos) VALUES "
                    "('Líder', 1, '{cargos:gerenciar}'), ('Soldado', 2, '{ponto:bater}')"
                )
            )
    finally:
        command.upgrade(ajustes, "head")
    with motor.begin() as c:
        cargos = c.execute(text("SELECT nome, escopos FROM cargo ORDER BY ordem")).all()
    assert [tuple(x) for x in cargos] == [
        ("Líder", ["cargos:gerenciar", "estrategias:criar"]),
        ("Soldado", ["ponto:bater"]),
    ]
