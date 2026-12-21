from sqlalchemy import CheckConstraint, ForeignKey, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.banco import Base, CriadoEm, Id
from app.contas.modelos import Membro


class Noticia(Base):
    __tablename__ = "noticia"
    __table_args__ = (
        CheckConstraint("char_length(titulo) BETWEEN 3 AND 120", name="titulo_tamanho"),
        Index(None, "publicada_em", "id"),
    )

    id: Mapped[Id]
    titulo: Mapped[str]
    resumo: Mapped[str]
    corpo: Mapped[str]
    autor_id: Mapped[int] = mapped_column(ForeignKey("membro.id"), index=True)
    publicada_em: Mapped[CriadoEm]
    membro: Mapped[Membro] = relationship(lazy="joined", innerjoin=True)

    @property
    def autor(self) -> str:
        return self.membro.nome
