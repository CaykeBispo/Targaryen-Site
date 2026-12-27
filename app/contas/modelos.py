"""Tabelas de quem é quem: cargos, membros e logins ativos."""

from datetime import datetime

from sqlalchemy import ARRAY, CheckConstraint, ForeignKey, Index, Text, exists, func, text
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship

from app.banco import Base, CriadoEm, Id
from app.ponto.modelos import Ponto

# Mesma lista do CONTRATO-API.md. Escopo novo pede migração, porque o banco confere.
ESCOPOS = (
    "ponto:bater",
    "ponto:ver_todos",
    "membros:cadastrar",
    "membros:editar",
    "membros:remover",
    "cargos:gerenciar",
    "formularios:gerenciar",
    "formularios:avaliar",
    "noticias:publicar",
    "estrategias:criar",
)
_LISTA_SQL = ", ".join(f"'{e}'" for e in ESCOPOS)


class Cargo(Base):
    __tablename__ = "cargo"
    __table_args__ = (
        CheckConstraint(f"escopos <@ ARRAY[{_LISTA_SQL}]::text[]", name="escopos_conhecidos"),
        CheckConstraint("ordem >= 1", name="ordem_positiva"),
        # Sem isto a casa poderia ficar sem ninguém capaz de mudar permissões.
        CheckConstraint(
            "ordem <> 1 OR 'cargos:gerenciar' = ANY (escopos)", name="primeiro_gerencia"
        ),
        Index("uq_cargo_nome", func.lower(text("nome")), unique=True),
    )

    id: Mapped[Id]
    nome: Mapped[str]
    ordem: Mapped[int] = mapped_column(unique=True)
    escopos: Mapped[list[str]] = mapped_column(ARRAY(Text))
    criado_em: Mapped[CriadoEm]


class Membro(Base):
    __tablename__ = "membro"
    __table_args__ = (
        CheckConstraint("usuario ~ '^[a-z0-9.-]{3,30}$'", name="usuario_formato"),
        # Quem saiu da casa libera o nome de usuário para outra pessoa.
        Index(
            "uq_membro_usuario_ativo",
            "usuario",
            unique=True,
            postgresql_where=text("desligado_em IS NULL"),
        ),
        CheckConstraint(
            "exercito IS NULL OR exercito IN "
            "('targaryen', 'mantos_dourados', 'mantos_brancos', 'nobres')",
            name="exercito_conhecido",
        ),
        CheckConstraint(
            "origem IN ('cadastro_admin', 'pedido_acesso')",
            name="origem_conhecida",
        ),
        CheckConstraint("posicao >= 1", name="posicao_positiva"),
    )

    id: Mapped[Id]
    nome: Mapped[str]
    usuario: Mapped[str]
    senha_hash: Mapped[str]
    # Verdadeiro enquanto a senha for a que o servidor gerou no cadastro.
    senha_provisoria: Mapped[bool] = mapped_column(server_default=text("false"))
    cargo_id: Mapped[int] = mapped_column(ForeignKey("cargo.id"), index=True)
    # Lugar entre os colegas do mesmo cargo. Quem não tem fica no fim, por nome.
    posicao: Mapped[int | None]
    desde: Mapped[CriadoEm]
    # Desligar só marca a data: ponto e notícias da pessoa continuam no histórico.
    desligado_em: Mapped[datetime | None]
    # Discord e exército entram no pedido de acesso; membros antigos podem ficar sem os dois.
    discord: Mapped[str | None]
    exercito: Mapped[str | None]
    origem: Mapped[str] = mapped_column(server_default=text("'cadastro_admin'"))
    cargo: Mapped[Cargo] = relationship(lazy="joined", innerjoin=True)


# Vem junto em toda consulta de membro: há um ponto aberto dele?
Membro.em_servico = column_property(
    exists().where(Ponto.membro_id == Membro.id, Ponto.saida.is_(None)).correlate_except(Ponto)
)


class Sessao(Base):
    """Login ativo. No banco fica só o resumo do código que está no cookie."""

    __tablename__ = "sessao"

    codigo_hash: Mapped[str] = mapped_column(primary_key=True)
    membro_id: Mapped[int] = mapped_column(ForeignKey("membro.id", ondelete="CASCADE"), index=True)
    expira_em: Mapped[datetime]
    membro: Mapped[Membro] = relationship(lazy="joined", innerjoin=True)
