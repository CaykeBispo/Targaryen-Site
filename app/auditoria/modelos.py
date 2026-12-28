"""Registro do que a administração fez no painel."""

from sqlalchemy import ForeignKey, Index, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.banco import Base, CriadoEm, Id


class Auditoria(Base):
    __tablename__ = "auditoria"
    __table_args__ = (Index(None, "quando"),)

    id: Mapped[Id]
    quando: Mapped[CriadoEm]
    ator_id: Mapped[int | None] = mapped_column(ForeignKey("membro.id", ondelete="SET NULL"))
    ator_nome: Mapped[str]
    acao: Mapped[str]
    alvo: Mapped[str]
    detalhe: Mapped[str | None] = mapped_column(Text)
