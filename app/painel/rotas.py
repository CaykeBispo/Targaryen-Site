"""Números da casa: os dois da página inicial e a visão geral do painel."""

from datetime import datetime, time, timedelta

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.acesso.modelos import PedidoAcesso
from app.banco import FUSO, BancoDep, agora
from app.contas.dependencias import MembroDep
from app.contas.modelos import Membro
from app.formularios.modelos import Resposta
from app.membros.servico import listar_cargos
from app.ponto.modelos import Ponto

rotas = APIRouter(prefix="/api", tags=["números"])

DIAS, SEMANAS = 7, 8


class ResumoPublico(BaseModel):
    membros: int
    em_servico: int


class EmServico(BaseModel):
    id: int
    nome: str
    cargo: str
    entrada: datetime


class ServicoDoDia(BaseModel):
    dia: datetime
    minutos: int
    membros: int


class TotalDoCargo(BaseModel):
    cargo: str
    total: int


class TotalDaSemana(BaseModel):
    ate: datetime
    total: int


class VisaoGeral(BaseModel):
    membros: int
    em_servico: list[EmServico]
    minutos_semana: int
    respostas_pendentes: int | None
    pedidos_pendentes: int | None
    sem_grupo: int | None
    servico_longo: int | None
    servico_por_dia: list[ServicoDoDia]
    membros_por_cargo: list[TotalDoCargo]
    membros_por_grupo: list[TotalDoCargo]
    membros_por_semana: list[TotalDaSemana]


@rotas.get("/resumo")
def numeros_da_casa(banco: BancoDep) -> ResumoPublico:
    membros, em_servico = banco.execute(
        select(func.count(), func.count().filter(Membro.em_servico)).where(
            Membro.desligado_em.is_(None)
        )
    ).one()
    return ResumoPublico(membros=membros, em_servico=em_servico)


def _servico_por_dia(banco: Session, hoje: datetime) -> list[ServicoDoDia]:
    """Cada registro conta no dia em que a pessoa entrou em serviço."""
    dias = [hoje - timedelta(days=d) for d in range(DIAS - 1, -1, -1)]
    somas = dict.fromkeys(dias, 0)
    quem = {d: set() for d in dias}
    for p in banco.scalars(select(Ponto).where(Ponto.entrada >= dias[0])):
        dia = datetime.combine(p.entrada.astimezone(FUSO).date(), time(), FUSO)
        if dia in somas:
            somas[dia] += p.minutos
            quem[dia].add(p.membro_id)
    return [ServicoDoDia(dia=d, minutos=somas[d], membros=len(quem[d])) for d in dias]


def _membros_por_semana(banco: Session, hoje: datetime) -> list[TotalDaSemana]:
    amanha = hoje + timedelta(days=1)
    datas = banco.execute(select(Membro.desde, Membro.desligado_em)).all()
    semanas = []
    for s in range(SEMANAS - 1, -1, -1):
        fim = amanha - timedelta(weeks=s)
        total = sum(desde < fim and (not saiu or saiu >= fim) for desde, saiu in datas)
        semanas.append(TotalDaSemana(ate=fim - timedelta(seconds=1), total=total))
    return semanas


@rotas.get("/painel/resumo")
def visao_geral(eu: MembroDep, banco: BancoDep) -> VisaoGeral:
    hoje = datetime.combine(agora().astimezone(FUSO).date(), time(), FUSO)
    abertos = banco.scalars(
        select(Ponto).where(Ponto.saida.is_(None)).order_by(Ponto.entrada, Ponto.id)
    )
    por_dia = _servico_por_dia(banco, hoje)
    cargos = listar_cargos(banco)
    pendentes = None
    if "formularios:avaliar" in eu.cargo.escopos:
        pendentes = banco.scalar(select(func.count()).where(Resposta.status == "pendente"))
    pedidos = None
    if "pedidos:ver" in eu.cargo.escopos:
        pedidos = banco.scalar(select(func.count()).where(PedidoAcesso.status == "pendente"))
    sem_grupo = None
    if "membros:ver" in eu.cargo.escopos:
        sem_grupo = banco.scalar(
            select(func.count()).where(Membro.desligado_em.is_(None), Membro.exercito.is_(None))
        )
    servico_longo = None
    if "ponto:ver_todos" in eu.cargo.escopos or "ponto:encerrar" in eu.cargo.escopos:
        limite = agora() - timedelta(hours=8)
        servico_longo = banco.scalar(
            select(func.count()).where(Ponto.saida.is_(None), Ponto.entrada <= limite)
        )
    grupos = banco.execute(
        select(Membro.exercito, func.count())
        .where(Membro.desligado_em.is_(None))
        .group_by(Membro.exercito)
    ).all()
    nomes = {
        "targaryen": "Targaryen",
        "mantos_dourados": "Mantos Dourados",
        "mantos_brancos": "Mantos Brancos",
        "nobres": "Nobres",
        None: "Ainda sem grupo",
    }
    return VisaoGeral(
        membros=sum(total for _, total in cargos),
        em_servico=[
            EmServico(
                id=p.membro.id, nome=p.membro.nome, cargo=p.membro.cargo.nome, entrada=p.entrada
            )
            for p in abertos
        ],
        minutos_semana=sum(d.minutos for d in por_dia),
        respostas_pendentes=pendentes,
        pedidos_pendentes=pedidos,
        sem_grupo=sem_grupo,
        servico_longo=servico_longo,
        servico_por_dia=por_dia,
        membros_por_cargo=[TotalDoCargo(cargo=c.nome, total=total) for c, total in cargos],
        membros_por_grupo=[
            TotalDoCargo(cargo=nomes.get(grupo, "Ainda sem grupo"), total=total)
            for grupo, total in grupos
        ],
        membros_por_semana=_membros_por_semana(banco, hoje),
    )
