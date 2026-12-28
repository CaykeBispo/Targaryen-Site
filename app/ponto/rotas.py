from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auditoria.servico import registrar
from app.banco import BancoDep, agora
from app.contas.dependencias import com_escopo, conferir_escopo
from app.contas.esquemas import Entrada, IdRecebido
from app.contas.modelos import Membro
from app.erros import ErroApp, erro_de_campo
from app.membros.servico import _exigir_alcance
from app.ponto.modelos import Ponto

rotas = APIRouter(prefix="/api/ponto", tags=["ponto"])

QuemBate = Annotated[Membro, com_escopo("ponto:bater")]
MAXIMO_NA_LISTA = 40
MAXIMO_FILTRADO = 200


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


class CorrecaoDePonto(Entrada):
    entrada: datetime
    saida: datetime | None = None


class LinhaDoRelatorio(BaseModel):
    membro_id: int
    nome: str
    cargo: str
    grupo: str | None
    minutos: int
    registros: int


class Relatorio(BaseModel):
    de: datetime | None
    ate: datetime | None
    minutos: int
    itens: list[LinhaDoRelatorio]


def _buscar(banco: Session, ponto_id: int) -> Ponto:
    ponto = banco.get(Ponto, ponto_id)
    if not ponto:
        raise ErroApp(404, "NAO_ENCONTRADO", "Esse registro de ponto não existe.")
    return ponto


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


@rotas.get("/relatorio")
def relatorio_de_ponto(
    eu: Annotated[Membro, com_escopo("ponto:relatorio")],
    banco: BancoDep,
    de: datetime | None = None,
    ate: datetime | None = None,
) -> Relatorio:
    consulta = select(Ponto)
    if de:
        consulta = consulta.where(Ponto.entrada >= de)
    if ate:
        consulta = consulta.where(Ponto.entrada <= ate)
    por_membro: dict[int, LinhaDoRelatorio] = {}
    total = 0
    for ponto in banco.scalars(consulta):
        linha = por_membro.get(ponto.membro_id)
        if not linha:
            linha = LinhaDoRelatorio(
                membro_id=ponto.membro.id,
                nome=ponto.membro.nome,
                cargo=ponto.membro.cargo.nome,
                grupo=ponto.membro.exercito,
                minutos=0,
                registros=0,
            )
            por_membro[ponto.membro_id] = linha
        linha.minutos += ponto.minutos
        linha.registros += 1
        total += ponto.minutos
    itens = sorted(por_membro.values(), key=lambda x: (-x.minutos, x.nome))
    return Relatorio(de=de, ate=ate, minutos=total, itens=itens)


@rotas.get("")
def listar_pontos(
    eu: QuemBate,
    banco: BancoDep,
    membro_id: Annotated[IdRecebido | Literal["todos"] | None, Query()] = None,
    de: datetime | None = None,
    ate: datetime | None = None,
) -> Registros:
    """Sem `membro_id`, os registros de quem pediu."""
    filtrado = de is not None or ate is not None
    consulta = (
        select(Ponto)
        .order_by(Ponto.entrada.desc(), Ponto.id.desc())
        .limit(MAXIMO_FILTRADO if filtrado else MAXIMO_NA_LISTA)
    )
    if membro_id not in (None, eu.id):
        conferir_escopo(eu, "ponto:ver_todos")
    if membro_id != "todos":
        consulta = consulta.where(Ponto.membro_id == (membro_id or eu.id))
    if de:
        consulta = consulta.where(Ponto.entrada >= de)
    if ate:
        consulta = consulta.where(Ponto.entrada <= ate)
    return Registros(itens=[Registro.model_validate(p) for p in banco.scalars(consulta)])


@rotas.post("/{ponto_id}/encerrar")
def encerrar_ponto(
    ponto_id: IdRecebido,
    eu: Annotated[Membro, com_escopo("ponto:encerrar")],
    banco: BancoDep,
) -> PontoFechado:
    ponto = _buscar(banco, ponto_id)
    if ponto.saida:
        raise ErroApp(409, "CONFLITO", "Esse serviço já foi encerrado.")
    _exigir_alcance(eu, ponto.membro.cargo)
    ponto.saida = agora()
    registrar(banco, eu, "ponto.encerrar", ponto.membro.nome)
    banco.commit()
    return PontoFechado.model_validate(ponto)


@rotas.patch("/{ponto_id}")
def corrigir_ponto(
    ponto_id: IdRecebido,
    dados: CorrecaoDePonto,
    eu: Annotated[Membro, com_escopo("ponto:corrigir")],
    banco: BancoDep,
) -> Registro:
    ponto = _buscar(banco, ponto_id)
    _exigir_alcance(eu, ponto.membro.cargo)
    momento = agora()
    if dados.entrada > momento:
        raise erro_de_campo("entrada", "A entrada não pode ficar no futuro.")
    if dados.saida and dados.saida > momento:
        raise erro_de_campo("saida", "A saída não pode ficar no futuro.")
    if dados.saida and dados.saida < dados.entrada:
        raise erro_de_campo("saida", "A saída precisa ser depois da entrada.")
    if dados.saida is None:
        aberto = banco.scalar(
            select(Ponto.id).where(
                Ponto.membro_id == ponto.membro_id,
                Ponto.saida.is_(None),
                Ponto.id != ponto.id,
            )
        )
        if aberto:
            raise ErroApp(409, "CONFLITO", "Essa pessoa já tem outro serviço em aberto.")
    ponto.entrada = dados.entrada
    ponto.saida = dados.saida
    registrar(banco, eu, "ponto.corrigir", ponto.membro.nome)
    try:
        banco.commit()
    except IntegrityError as e:
        raise ErroApp(409, "CONFLITO", "Não deu para corrigir este registro agora.") from e
    return Registro.model_validate(ponto)
