"""Estratégias da casa: o plano de batalha e quem pode ver."""

from datetime import datetime

from sqlalchemy import CheckConstraint, ForeignKey, Index, Text, func, text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.acesso.modelos import EXERCITOS
from app.banco import Base, CriadoEm, Id
from app.contas.modelos import Membro

# "todos" é a casa inteira. Lista vazia é rascunho: só o autor vê.
PUBLICOS = ("todos", *EXERCITOS)
_LISTA_SQL = ", ".join(f"'{p}'" for p in PUBLICOS)


class Estrategia(Base):
    __tablename__ = "estrategia"
    __table_args__ = (
        CheckConstraint("char_length(nome) BETWEEN 3 AND 80", name="nome_tamanho"),
        CheckConstraint(f"publico <@ ARRAY[{_LISTA_SQL}]::text[]", name="publico_conhecido"),
        Index(None, "criada_em", "id"),
    )

    id: Mapped[Id]
    nome: Mapped[str]
    descricao: Mapped[str]
    publico: Mapped[list[str]] = mapped_column(ARRAY(Text))
    # Peças e momentos são sempre lidos e gravados juntos, por isso ficam em uma coluna só.
    plano: Mapped[dict] = mapped_column(JSONB)
    # Sobe a cada gravação. Impede que uma pessoa apague sem querer o que outra acabou de salvar.
    versao: Mapped[int] = mapped_column(server_default=text("1"))
    autor_id: Mapped[int] = mapped_column(ForeignKey("membro.id"), index=True)
    criada_em: Mapped[CriadoEm]
    atualizada_em: Mapped[datetime] = mapped_column(server_default=func.now())
    membro: Mapped[Membro] = relationship(lazy="joined", innerjoin=True)
