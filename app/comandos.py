"""Tarefas de terminal: uv run python -m app.comandos criar-lider (ou nova-senha)"""

import argparse
import getpass
import sys

from pydantic import ValidationError

from app.banco import CriarSessao, motor
from app.contas.esquemas import NovoLider
from app.contas.servico import criar_lider
from app.erros import ErroApp, traduzir
from app.membros.servico import gerar_senha_pelo_terminal


def comando_criar_lider() -> None:
    if motor is None:
        raise SystemExit("Preencha DATABASE_URL no arquivo .env antes.")
    try:
        dados = NovoLider(
            nome=input("Nome do personagem: "),
            usuario=input("Usuário para entrar (minúsculas, números, ponto e traço): "),
            senha=getpass.getpass("Senha (mínimo 10 caracteres, não aparece ao digitar): "),
        )
        nome_cargo = input("Nome do cargo do topo [Líder da Casa]: ").strip() or "Líder da Casa"
        with CriarSessao() as banco:
            membro = criar_lider(banco, dados.nome, dados.usuario, dados.senha, nome_cargo)
    except ValidationError as e:
        linhas = [f"  {x['loc'][0]}: {traduzir(x)}" for x in e.errors()]
        raise SystemExit("Confira:\n" + "\n".join(linhas)) from None
    except ErroApp as e:
        raise SystemExit(e.mensagem) from None
    sys.stdout.write(f"{membro.nome} já pode entrar, no cargo {membro.cargo.nome}.\n")


def comando_nova_senha() -> None:
    """Para o líder que esqueceu a senha; os outros membros resolvem pelo painel."""
    if motor is None:
        raise SystemExit("Preencha DATABASE_URL no arquivo .env antes.")
    usuario = input("Usuário: ").strip().lower()
    try:
        with CriarSessao() as banco:
            senha = gerar_senha_pelo_terminal(banco, usuario)
    except ErroApp as e:
        raise SystemExit(e.mensagem) from None
    sys.stdout.write(f"Senha provisória: {senha}\nO site pede uma nova no próximo acesso.\n")


if __name__ == "__main__":
    comandos = {"criar-lider": comando_criar_lider, "nova-senha": comando_nova_senha}
    leitor = argparse.ArgumentParser(description=__doc__)
    leitor.add_argument("comando", choices=comandos)
    comandos[leitor.parse_args().comando]()
