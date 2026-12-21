"""Formulários do site e o que chega por eles."""

from sqlalchemy import CheckConstraint, Index
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.banco import Base, CriadoEm, Id

ICONES = ("pena", "espada", "escudo", "torre", "coroa", "alianca", "pergaminho", "chama")
SITUACOES = ("pendente", "aprovada", "recusada")


def _um_de(coluna: str, valores: tuple[str, ...]) -> str:
    return f"{coluna} IN ({', '.join(repr(v) for v in valores)})"


class Formulario(Base):
    __tablename__ = "formulario"
    __table_args__ = (CheckConstraint(_um_de("icone", ICONES), name="icone_conhecido"),)

    id: Mapped[Id]
    # É o "id" da API e do endereço (/formularios.html#exercito). Não muda com o título.
    codigo: Mapped[str] = mapped_column(unique=True)
    titulo: Mapped[str]
    descricao: Mapped[str]
    botao: Mapped[str]
    icone: Mapped[str]
    ativo: Mapped[bool]
    # As perguntas são sempre lidas e gravadas todas juntas, por isso ficam em uma coluna só.
    campos: Mapped[list[dict]] = mapped_column(JSONB)
    criado_em: Mapped[CriadoEm]


class Resposta(Base):
    __tablename__ = "resposta"
    __table_args__ = (
        CheckConstraint(_um_de("status", SITUACOES), name="status_conhecido"),
        Index(None, "status", "enviada_em"),
    )

    id: Mapped[Id]
    # Cópias, e não ligação: a resposta continua legível se o formulário mudar ou for apagado.
    formulario_codigo: Mapped[str]
    formulario_titulo: Mapped[str]
    campos: Mapped[list[dict]] = mapped_column(JSONB)
    status: Mapped[str] = mapped_column(server_default="pendente")
    enviada_em: Mapped[CriadoEm]
