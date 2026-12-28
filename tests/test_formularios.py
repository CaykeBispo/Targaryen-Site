from concurrent.futures import ThreadPoolExecutor

import pytest

MONTA = (
    "formularios:criar",
    "formularios:editar",
    "formularios:publicar",
    "formularios:apagar",
    "formularios:avaliar",
)


def pergunta(**mudancas):
    return {"id": None, "tipo": "texto", "rotulo": "Nome", "ajuda": "", "obrigatorio": True} | (
        mudancas
    )


def corpo(**mudancas):
    return {
        "titulo": "Alistamento no Exército",
        "descricao": "",
        "botao": "",
        "icone": "espada",
        "ativo": True,
        "campos": [
            pergunta(),
            pergunta(tipo="escolha", rotulo="Arma", obrigatorio=False, opcoes=["Arco", "Lança"]),
        ],
    } | mudancas


@pytest.fixture
def ana(entrar_como):
    return entrar_como("ana", escopos=MONTA)


@pytest.fixture
def aberto(ana):
    r = ana.post("/api/formularios", json=corpo())
    assert r.status_code == 201, r.text
    return r.json()


def test_criar_no_formato_do_contrato(aberto, visitante):
    assert aberto == {
        "id": "alistamento-no-exercito",
        "titulo": "Alistamento no Exército",
        "descricao": "",
        "botao": "Enviar",
        "icone": "espada",
        "ativo": True,
        "campos": [
            {"id": "p1", "max": 120, "opcoes": None}
            | {k: v for k, v in pergunta().items() if v}
            | {"id": "p1", "ajuda": ""},
            {
                "id": "p2",
                "tipo": "escolha",
                "rotulo": "Arma",
                "ajuda": "",
                "obrigatorio": False,
                "max": 120,
                "opcoes": ["Arco", "Lança"],
            },
        ],
    }
    assert visitante.get("/api/formularios").json() == {"itens": [aberto]}


def test_mesmo_titulo_ao_mesmo_tempo_ganha_codigos_diferentes(ana):
    with ThreadPoolExecutor(4) as varios:
        todos = list(varios.map(lambda _: ana.post("/api/formularios", json=corpo()), range(4)))
    assert sorted(r.json()["id"] for r in todos) == [
        "alistamento-no-exercito",
        "alistamento-no-exercito-2",
        "alistamento-no-exercito-3",
        "alistamento-no-exercito-4",
    ]


def test_erros_saem_com_a_posicao_da_pergunta(ana):
    ruim = corpo(
        titulo="x",
        campos=[
            pergunta(rotulo=" "),
            pergunta(tipo="escolha", opcoes=["Arco", "Arco "]),
            pergunta(tipo="escolha"),
        ],
    )
    campos = ana.post("/api/formularios", json=ruim).json()["erro"]["campos"]
    assert set(campos) == {"titulo", "campos.0.rotulo", "campos.1.opcoes", "campos.2.opcoes"}
    assert campos["campos.2.opcoes"].startswith("Escreva pelo menos duas")
    for lista in ([], [pergunta()] * 31):
        r = ana.post("/api/formularios", json=corpo(campos=lista))
        assert set(r.json()["erro"]["campos"]) == {"campos"}


def test_alterar_mantem_o_codigo_das_perguntas(ana, aberto):
    p1, p2 = aberto["campos"]
    for p in (p1, p2):
        del p["max"]
    novo = corpo(titulo="Outro título", campos=[p2, pergunta(rotulo="Nova"), p1 | {"id": "falso"}])
    r = ana.patch(f"/api/formularios/{aberto['id']}", json=novo)
    assert r.status_code == 200, r.text
    assert r.json()["id"] == aberto["id"]
    assert [c["id"] for c in r.json()["campos"]] == ["p2", "p3", "p4"]
    assert ana.patch("/api/formularios/nenhum", json=novo).status_code == 404


def test_fechado_so_aparece_para_quem_monta(ana, aberto, visitante, entrar_como):
    ana.patch(f"/api/formularios/{aberto['id']}", json=corpo(ativo=False))
    assert visitante.get("/api/formularios").json() == {"itens": []}
    assert visitante.get("/api/formularios?todos=1").status_code == 401
    assert entrar_como("bia").get("/api/formularios?todos=1").status_code == 403
    assert len(ana.get("/api/formularios?todos=1").json()["itens"]) == 1
    r = visitante.post(f"/api/formularios/{aberto['id']}/respostas", json={"respostas": {}})
    assert r.status_code == 404


def test_receber_e_avaliar(ana, aberto, visitante):
    endereco = f"/api/formularios/{aberto['id']}/respostas"

    def enviar(**respostas):
        return visitante.post(endereco, json={"respostas": respostas})

    assert set(enviar(p2="Machado").json()["erro"]["campos"]) == {"p1", "p2"}
    assert set(enviar(p1="a" * 121).json()["erro"]["campos"]) == {"p1"}
    assert enviar(p1="a\0b").status_code == 422
    r = enviar(p1=" <b>Daemon</b> ", p2="", desconhecida="x")
    assert (r.status_code, r.json()["status"]) == (201, "pendente")

    # Apagar o formulário não perde o que chegou.
    assert ana.delete(f"/api/formularios/{aberto['id']}").status_code == 204
    [recebida] = ana.get("/api/respostas").json()["itens"]
    assert recebida.pop("enviada_em")
    assert recebida == {
        "id": r.json()["id"],
        "formulario_id": aberto["id"],
        "formulario_titulo": "Alistamento no Exército",
        "status": "pendente",
        "campos": [{"rotulo": "Nome", "valor": "<b>Daemon</b>"}],
    }
    r = ana.patch(f"/api/respostas/{recebida['id']}", json={"status": "aprovada"})
    assert r.json()["status"] == "aprovada"
    assert ana.get("/api/respostas?status=pendente").json()["itens"] == []
    assert len(ana.get("/api/respostas?status=aprovada").json()["itens"]) == 1
    assert ana.patch("/api/respostas/1", json={"status": "x"}).status_code == 422
    assert ana.patch("/api/respostas/999", json={"status": "aprovada"}).status_code == 404


def test_envio_publico_tem_limite(aberto, visitante):
    endereco = f"/api/formularios/{aberto['id']}/respostas"
    codigos = [
        visitante.post(endereco, json={"respostas": {"p1": "Daemon"}}).status_code
        for _ in range(11)
    ]
    assert codigos == [201] * 10 + [429]
