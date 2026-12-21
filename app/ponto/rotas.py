from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from app.banco import BancoDep, agora
from app.contas.dependencias import com_escopo, conferir_escopo
from app.contas.esquemas import IdRecebido
from app.contas.modelos import Membro
from app.erros import ErroApp
from app.ponto.modelos import Ponto

rotas = APIRouter(prefix="/api/ponto", tags=["ponto"])

QuemBate = Annotated[Membro, com_escopo("ponto:bater")]
MAXIMO_NA_LISTA = 40


class PontoAberto(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    entrada: datetime


class PontoAtual(BaseModel):
    aberto: PontoAberto | None


class PontoFechado(PontoAberto):
    saida: datetime
    minutos: int


class NomeDoMembro(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str


class Registro(PontoAberto):
    membro: NomeDoMembro
    saida: datetime | None
    minutos: int


class Registros(BaseModel):
    itens: list[Registro]


@rotas.get("/atual")
def ponto_atual(eu: QuemBate, banco: BancoDep) -> PontoAtual:
    aberto = banco.scalar(select(Ponto).where(Ponto.membro_id == eu.id, Ponto.saida.is_(None)))
    return PontoAtual(aberto=aberto and PontoAberto.model_validate(aberto))


@rotas.post("/entrada", status_code=201)
def entrar_em_servico(eu: QuemBate, banco: BancoDep) -> PontoAberto:
    ponto = Ponto(membro_id=eu.id, entrada=agora())
    banco.add(ponto)
    try:
        banco.commit()
    except IntegrityError as e:
        raise ErroApp(409, "CONFLITO", "Você já está em serviço.") from e
    return PontoAberto.model_validate(ponto)


@rotas.post("/saida")
def sair_de_servico(eu: QuemBate, banco: BancoDep) -> PontoFechado:
    # Uma instrução só: de dois cliques ao mesmo tempo, um fecha e o outro não acha nada.
    ponto = banco.scalar(
        update(Ponto)
        .where(Ponto.membro_id == eu.id, Ponto.saida.is_(None))
        .values(saida=agora())
        .returning(Ponto)
    )
    if not ponto:
        raise ErroApp(409, "CONFLITO", "Você não está em serviço.")
    resposta = PontoFechado.model_validate(ponto)
    banco.commit()
    return resposta


@rotas.get("")
def listar_pontos(
    eu: QuemBate,
    banco: BancoDep,
    membro_id: Annotated[IdRecebido | Literal["todos"] | None, Query()] = None,
) -> Registros:
    """Sem `membro_id`, os registros de quem pediu."""
    consulta = select(Ponto).order_by(Ponto.entrada.desc(), Ponto.id.desc()).limit(MAXIMO_NA_LISTA)
    if membro_id not in (None, eu.id):
        conferir_escopo(eu, "ponto:ver_todos")
    if membro_id != "todos":
        consulta = consulta.where(Ponto.membro_id == (membro_id or eu.id))
    return Registros(itens=[Registro.model_validate(p) for p in banco.scalars(consulta)])
