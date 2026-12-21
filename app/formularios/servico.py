"""Regras dos formulários: código do endereço, código das perguntas e conferência do envio."""

import re
import unicodedata

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.erros import ErroApp
from app.formularios.esquemas import MAXIMO_DE_LETRAS, FormularioRecebido, PerguntaRecebida
from app.formularios.modelos import Formulario, Resposta


def _codigo_do_titulo(banco: Session, titulo: str) -> str:
    sem_acento = unicodedata.normalize("NFD", titulo).encode("ascii", "ignore").decode().lower()
    base = re.sub(r"[^a-z0-9]+", "-", sem_acento)[:40].strip("-") or "formulario"
    # A trava, solta no commit, impede que dois formulários iguais escolham o mesmo código.
    banco.execute(select(func.pg_advisory_xact_lock(func.hashtextextended("formulario", 0))))
    usados = set(banco.scalars(select(Formulario.codigo).where(Formulario.codigo.startswith(base))))
    codigo, n = base, 2
    while codigo in usados:
        codigo, n = f"{base}-{n}", n + 1
    return codigo


def _montar_perguntas(perguntas: list[PerguntaRecebida], conhecidas: set[str]) -> list[dict]:
    """Pergunta que já existia mantém o código dela; o resto ganha um novo."""
    livres = set(conhecidas)
    codigos = []
    for p in perguntas:
        codigos.append(p.id if p.id in livres else None)
        livres.discard(p.id)
    n = 0
    saida = []
    for p, codigo in zip(perguntas, codigos, strict=True):
        while codigo is None:
            n += 1
            if f"p{n}" not in conhecidas:
                codigo = f"p{n}"
        saida.append(
            p.model_dump(exclude_none=True) | {"id": codigo, "max": MAXIMO_DE_LETRAS[p.tipo]}
        )
    return saida


def _aplicar(formulario: Formulario, dados: FormularioRecebido) -> None:
    conhecidas = {c["id"] for c in formulario.campos or []}
    formulario.titulo = dados.titulo
    formulario.descricao = dados.descricao
    formulario.botao = dados.botao or "Enviar"
    formulario.icone = dados.icone
    formulario.ativo = dados.ativo
    formulario.campos = _montar_perguntas(dados.campos, conhecidas)


def listar(banco: Session, todos: bool) -> list[Formulario]:
    consulta = select(Formulario).order_by(Formulario.id)
    return banco.scalars(consulta if todos else consulta.where(Formulario.ativo)).all()


def buscar(banco: Session, codigo: str, so_aberto: bool = False) -> Formulario:
    formulario = banco.scalar(select(Formulario).where(Formulario.codigo == codigo))
    if not formulario or (so_aberto and not formulario.ativo):
        raise ErroApp(404, "NAO_ENCONTRADO", "Este formulário não está aberto.")
    return formulario


def criar(banco: Session, dados: FormularioRecebido) -> Formulario:
    formulario = Formulario(codigo=_codigo_do_titulo(banco, dados.titulo))
    _aplicar(formulario, dados)
    banco.add(formulario)
    banco.commit()
    return formulario


def alterar(banco: Session, codigo: str, dados: FormularioRecebido) -> Formulario:
    formulario = buscar(banco, codigo)
    _aplicar(formulario, dados)
    banco.commit()
    return formulario


def apagar(banco: Session, codigo: str) -> None:
    banco.delete(buscar(banco, codigo))
    banco.commit()


def _problema(pergunta: dict, valor: str) -> str | None:
    if not valor:
        return "Preencha este campo." if pergunta["obrigatorio"] else None
    if len(valor) > pergunta["max"]:
        return f"Use no máximo {pergunta['max']} letras."
    if pergunta["tipo"] == "escolha" and valor not in pergunta["opcoes"]:
        return "Escolha uma das opções."
    return None


def receber(banco: Session, codigo: str, respostas: dict[str, str]) -> Resposta:
    formulario = buscar(banco, codigo, so_aberto=True)
    problemas = {
        p["id"]: problema
        for p in formulario.campos
        if (problema := _problema(p, respostas.get(p["id"], "")))
    }
    if problemas:
        raise ErroApp(422, "VALIDACAO", "Confira os campos destacados.", problemas)
    resposta = Resposta(
        formulario_codigo=formulario.codigo,
        formulario_titulo=formulario.titulo,
        campos=[
            {"rotulo": p["rotulo"], "valor": respostas[p["id"]]}
            for p in formulario.campos
            if respostas.get(p["id"])
        ],
    )
    banco.add(resposta)
    banco.commit()
    banco.refresh(resposta)
    return resposta
