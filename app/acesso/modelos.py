"""Pedido de acesso com juramento, e o registro de correção de exército."""

from datetime import datetime

from sqlalchemy import CheckConstraint, ForeignKey, Index, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from app.banco import Base, CriadoEm, Id

# Os grupos da casa. Nobre não é tropa, mas pede acesso e vê estratégias como os outros.
EXERCITOS = ("targaryen", "mantos_dourados", "mantos_brancos", "nobres")
STATUS_PEDIDO = ("pendente", "aprovado", "recusado")
ORIGENS = ("cadastro_admin", "pedido_acesso")


class PedidoAcesso(Base):
    """Quem ainda não é da casa: o membro só nasce quando o administrador libera."""

    __tablename__ = "pedido_acesso"
    __table_args__ = (
        CheckConstraint(
            "exercito IN ('targaryen', 'mantos_dourados', 'mantos_brancos', 'nobres')",
            name="exercito_conhecido",
        ),
        CheckConstraint("status IN ('pendente', 'aprovado', 'recusado')", name="status_conhecido"),
        Index(
            "uq_pedido_acesso_nome_pendente",
            text("lower(nome_rp)"),
            unique=True,
            postgresql_where=text("status = 'pendente'"),
        ),
        Index(
            "uq_pedido_acesso_discord_pendente",
            "discord",
            unique=True,
            postgresql_where=text("status = 'pendente'"),
        ),
        Index("ix_pedido_acesso_status_jurado_em", "status", "jurado_em"),
    )

    id: Mapped[Id]
    nome_rp: Mapped[str]
    discord: Mapped[str]
    senha_hash: Mapped[str]
    exercito: Mapped[str]
    status: Mapped[str] = mapped_column(server_default=text("'pendente'"))
    jurado_em: Mapped[CriadoEm]
    analisado_em: Mapped[datetime | None]
    analisado_por: Mapped[int | None] = mapped_column(ForeignKey("membro.id"))
    motivo_recusa: Mapped[str | None] = mapped_column(Text)
    membro_id: Mapped[int | None] = mapped_column(ForeignKey("membro.id"))


class HistoricoExercito(Base):
    """Toda correção de exército feita pelo administrador fica registrada."""

    __tablename__ = "historico_exercito"

    id: Mapped[Id]
    membro_id: Mapped[int] = mapped_column(ForeignKey("membro.id"), index=True)
    exercito_anterior: Mapped[str | None]
    exercito_novo: Mapped[str | None]
    alterado_por: Mapped[int] = mapped_column(ForeignKey("membro.id"))
    alterado_em: Mapped[CriadoEm]
