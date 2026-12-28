"""Os testes de dados usam um Postgres de verdade, porque travas e regras do banco fazem parte
do sistema. Sem DATABASE_URL_TESTE eles são pulados e só os testes das páginas rodam."""

import os
from pathlib import Path

import pytest
from dotenv import dotenv_values

RAIZ = Path(__file__).resolve().parent.parent

url = os.environ.get("DATABASE_URL_TESTE") or dotenv_values(RAIZ / ".env").get("DATABASE_URL_TESTE")
if url and not url.split("?")[0].endswith("_teste"):
    pytest.exit(
        "DATABASE_URL_TESTE precisa apontar para um banco com nome terminado em _teste, "
        "porque os testes apagam tudo.",
        returncode=2,
    )
os.environ |= {"DATABASE_URL": url or "", "AMBIENTE": "teste"}

import app.config as ajustes  # noqa: E402

# Variável vazia faria o .env valer; assim o banco de verdade nunca chega aos testes.
ajustes.config = ajustes.Config(_env_file=None)

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import select, text  # noqa: E402

from app.banco import Base, CriarSessao, motor  # noqa: E402
from app.contas.modelos import Cargo, Membro  # noqa: E402
from app.contas.servico import senhas  # noqa: E402
from app.main import app  # noqa: E402

SENHA = "senha-de-teste-1"


@pytest.fixture(scope="session")
def tabelas():
    if motor is None:
        pytest.skip("sem DATABASE_URL_TESTE")
    with motor.begin() as c:
        c.execute(text("DROP SCHEMA public CASCADE"))
        c.execute(text("CREATE SCHEMA public"))
    command.upgrade(Config(RAIZ / "alembic.ini"), "head")


@pytest.fixture
def banco_vazio(tabelas):
    nomes = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with motor.begin() as c:
        c.execute(text(f"TRUNCATE {nomes} RESTART IDENTITY CASCADE"))


@pytest.fixture
def banco(banco_vazio):
    with CriarSessao() as b:
        yield b


@pytest.fixture
def visitante(banco_vazio):
    return TestClient(app)


@pytest.fixture
def cadastrar(banco_vazio):
    """cadastrar("ana") cria a membro direto no banco, em um cargo com os escopos dados."""

    def _cadastrar(nome: str, escopos=("ponto:bater",), provisoria: bool = False) -> None:
        with CriarSessao() as b:
            if not b.scalar(select(Cargo).where(Cargo.nome == "Topo")):
                b.add(Cargo(nome="Topo", ordem=1, escopos=["cargos:permissoes"]))
                b.flush()
            ordem = b.query(Cargo).count() + 1
            cargo = Cargo(nome=f"Cargo {ordem}", ordem=ordem, escopos=list(escopos))
            b.add(
                Membro(
                    nome=nome.title(),
                    usuario=nome,
                    senha_hash=senhas.hash(SENHA),
                    senha_provisoria=provisoria,
                    cargo=cargo,
                )
            )
            b.commit()

    return _cadastrar


@pytest.fixture
def entrar_como(cadastrar):
    """entrar_como("ana") devolve um navegador já logado."""

    def _entrar(nome: str, **opcoes) -> TestClient:
        cadastrar(nome, **opcoes)
        navegador = TestClient(app)
        r = navegador.post("/api/sessao", json={"usuario": nome, "senha": SENHA})
        assert r.status_code == 200, r.text
        return navegador

    return _entrar
