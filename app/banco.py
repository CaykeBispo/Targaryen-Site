"""Conexão com o Postgres (Supabase) e tipos usados em todas as tabelas."""

from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import Depends
from sqlalchemy import (
    BigInteger,
    DateTime,
    Engine,
    Identity,
    MetaData,
    Text,
    create_engine,
    func,
    make_url,
)
from sqlalchemy.orm import DeclarativeBase, Session, mapped_column, sessionmaker

from app.config import config
from app.erros import ErroApp


def _criar_motor(endereco: str) -> Engine:
    url = make_url(endereco)
    # O pooler do Supabase (porta 6543) troca de conexão a cada transação, e comando
    # preparado em uma não existe na outra. None desliga esse recurso do psycopg.
    opcoes = {"prepare_threshold": None, "connect_timeout": 10}
    if url.host not in {"localhost", "127.0.0.1"} and "sslmode" not in url.query:
        opcoes["sslmode"] = "require"
    # Poucas conexões por processo: a Vercel pode abrir vários ao mesmo tempo.
    return create_engine(
        url, connect_args=opcoes, pool_pre_ping=True, pool_size=3, max_overflow=5, pool_recycle=300
    )


motor = _criar_motor(config.database_url) if config.database_url else None
CriarSessao = sessionmaker(motor, expire_on_commit=False)


class Base(DeclarativeBase):
    type_annotation_map = {str: Text, datetime: DateTime(timezone=True)}  # noqa: RUF012
    metadata = MetaData(
        naming_convention={
            "ix": "ix_%(table_name)s_%(column_0_N_name)s",
            "uq": "uq_%(table_name)s_%(column_0_N_name)s",
            "ck": "ck_%(table_name)s_%(constraint_name)s",
            "fk": "fk_%(table_name)s_%(column_0_name)s",
            "pk": "pk_%(table_name)s",
        }
    )


Id = Annotated[int, mapped_column(BigInteger, Identity(always=True), primary_key=True)]
CriadoEm = Annotated[datetime, mapped_column(server_default=func.now())]


# O dia da casa vira à meia-noite de Brasília, não à do servidor.
FUSO = ZoneInfo("America/Sao_Paulo")


def agora() -> datetime:
    return datetime.now(UTC)


def abrir_banco() -> Iterator[Session]:
    if motor is None:
        raise ErroApp(503, "SEM_BANCO", "Esta parte do site ainda não está ligada.")
    with CriarSessao() as banco:
        yield banco  # sem commit, tudo é desfeito ao fechar


BancoDep = Annotated[Session, Depends(abrir_banco)]
