from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import BaseModel, ConfigDict, StringConstraints
from sqlalchemy import func, select
from sqlalchemy.orm import Session, defer

from app.auditoria.servico import registrar
from app.banco import BancoDep
from app.contas.dependencias import com_escopo
from app.contas.esquemas import Entrada, IdRecebido
from app.contas.modelos import Membro
from app.erros import ErroApp
from app.noticias.modelos import Noticia

rotas = APIRouter(prefix="/api/noticias", tags=["notícias"])

QuemCria = Annotated[Membro, com_escopo("noticias:criar")]
QuemEdita = Annotated[Membro, com_escopo("noticias:editar")]
QuemApaga = Annotated[Membro, com_escopo("noticias:apagar")]
POR_PAGINA = 4


def _texto(minimo: int, maximo: int) -> StringConstraints:
    return StringConstraints(strip_whitespace=True, min_length=minimo, max_length=maximo)


class NoticiaRecebida(Entrada):
    titulo: Annotated[str, _texto(3, 120)]
    resumo: Annotated[str, _texto(3, 240)]
    corpo: Annotated[str, _texto(1, 20_000)]


class NoticiaNaLista(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    titulo: str
    resumo: str
    autor: str
    publicada_em: datetime


class NoticiaCompleta(NoticiaNaLista):
    corpo: str


class PaginaDeNoticias(BaseModel):
    itens: list[NoticiaNaLista]
    pagina: int
    total_paginas: int
    total: int


def _buscar(banco: Session, noticia_id: int) -> Noticia:
    noticia = banco.get(Noticia, noticia_id)
    if not noticia:
        raise ErroApp(404, "NAO_ENCONTRADO", "Essa notícia não existe mais.")
    return noticia


@rotas.get("")
def listar_noticias(
    banco: BancoDep, pagina: Annotated[int, Query(ge=1, le=100_000)] = 1
) -> PaginaDeNoticias:
    """Pública. Página além do fim devolve a última."""
    total = banco.scalar(select(func.count()).select_from(Noticia))
    paginas = max(1, -(-total // POR_PAGINA))
    pagina = min(pagina, paginas)
    itens = banco.scalars(
        select(Noticia)
        .options(defer(Noticia.corpo))
        .order_by(Noticia.publicada_em.desc(), Noticia.id.desc())
        .limit(POR_PAGINA)
        .offset((pagina - 1) * POR_PAGINA)
    )
    return PaginaDeNoticias(
        itens=[NoticiaNaLista.model_validate(n) for n in itens],
        pagina=pagina,
        total_paginas=paginas,
        total=total,
    )


@rotas.get("/{noticia_id}")
def ler_noticia(noticia_id: IdRecebido, banco: BancoDep) -> NoticiaCompleta:
    return NoticiaCompleta.model_validate(_buscar(banco, noticia_id))


@rotas.post("", status_code=201)
def publicar(dados: NoticiaRecebida, eu: QuemCria, banco: BancoDep) -> NoticiaCompleta:
    noticia = Noticia(**dados.model_dump(), membro=eu)
    banco.add(noticia)
    registrar(banco, eu, "noticia.criar", dados.titulo)
    banco.commit()
    return NoticiaCompleta.model_validate(noticia)


@rotas.patch("/{noticia_id}")
def corrigir(
    noticia_id: IdRecebido, dados: NoticiaRecebida, eu: QuemEdita, banco: BancoDep
) -> NoticiaCompleta:
    """Autor e data de publicação continuam os originais."""
    noticia = _buscar(banco, noticia_id)
    for campo, valor in dados.model_dump().items():
        setattr(noticia, campo, valor)
    registrar(banco, eu, "noticia.editar", dados.titulo)
    banco.commit()
    return NoticiaCompleta.model_validate(noticia)


@rotas.delete("/{noticia_id}", status_code=204)
def apagar(noticia_id: IdRecebido, eu: QuemApaga, banco: BancoDep) -> None:
    noticia = _buscar(banco, noticia_id)
    registrar(banco, eu, "noticia.apagar", noticia.titulo)
    banco.delete(noticia)
    banco.commit()
