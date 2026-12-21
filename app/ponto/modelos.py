"""Registro de ponto: quando cada membro entrou e saiu de serviço."""

from datetime import datetime

from sqlalchemy import CheckConstraint, ForeignKey, Index, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.banco import Base, Id, agora


class Ponto(Base):
    __tablename__ = "ponto"
    __table_args__ = (
        CheckConstraint("saida >= entrada", name="saida_depois"),
        # Garante um ponto aberto por pessoa, mesmo com dois cliques ao mesmo tempo.
        Index("uq_ponto_aberto", "membro_id", unique=True, postgresql_where=text("saida IS NULL")),
        Index(None, "membro_id", "entrada"),
        Index(None, "entrada"),
    )

    id: Mapped[Id]
    membro_id: Mapped[int] = mapped_column(ForeignKey("membro.id"))
    entrada: Mapped[datetime] = mapped_column(server_default=func.now())
    saida: Mapped[datetime | None]
    membro: Mapped["Membro"] = relationship(lazy="joined", innerjoin=True)  # noqa: F821

    @property
    def minutos(self) -> int:
        return max(0, round(((self.saida or agora()) - self.entrada).total_seconds() / 60))
