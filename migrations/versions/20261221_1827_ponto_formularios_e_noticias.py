"""ponto formularios e noticias"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "5442b59e4ff0"
down_revision = "48de06c71792"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "formulario",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("codigo", sa.Text(), nullable=False),
        sa.Column("titulo", sa.Text(), nullable=False),
        sa.Column("descricao", sa.Text(), nullable=False),
        sa.Column("botao", sa.Text(), nullable=False),
        sa.Column("icone", sa.Text(), nullable=False),
        sa.Column("ativo", sa.Boolean(), nullable=False),
        sa.Column("campos", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column(
            "criado_em", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint(
            "icone IN ('pena', 'espada', 'escudo', 'torre', 'coroa', 'alianca', 'pergaminho', 'chama')",
            name=op.f("ck_formulario_icone_conhecido"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_formulario")),
        sa.UniqueConstraint("codigo", name=op.f("uq_formulario_codigo")),
    )
    op.create_table(
        "resposta",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("formulario_codigo", sa.Text(), nullable=False),
        sa.Column("formulario_titulo", sa.Text(), nullable=False),
        sa.Column("campos", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("status", sa.Text(), server_default="pendente", nullable=False),
        sa.Column(
            "enviada_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('pendente', 'aprovada', 'recusada')",
            name=op.f("ck_resposta_status_conhecido"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_resposta")),
    )
    op.create_index(
        op.f("ix_resposta_status_enviada_em"), "resposta", ["status", "enviada_em"], unique=False
    )
    op.create_table(
        "noticia",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("titulo", sa.Text(), nullable=False),
        sa.Column("resumo", sa.Text(), nullable=False),
        sa.Column("corpo", sa.Text(), nullable=False),
        sa.Column("autor_id", sa.BigInteger(), nullable=False),
        sa.Column(
            "publicada_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "char_length(titulo) BETWEEN 3 AND 120", name=op.f("ck_noticia_titulo_tamanho")
        ),
        sa.ForeignKeyConstraint(["autor_id"], ["membro.id"], name=op.f("fk_noticia_autor_id")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_noticia")),
    )
    op.create_index(op.f("ix_noticia_autor_id"), "noticia", ["autor_id"], unique=False)
    op.create_index(
        op.f("ix_noticia_publicada_em_id"), "noticia", ["publicada_em", "id"], unique=False
    )
    op.create_table(
        "ponto",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("membro_id", sa.BigInteger(), nullable=False),
        sa.Column(
            "entrada", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.Column("saida", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("saida >= entrada", name=op.f("ck_ponto_saida_depois")),
        sa.ForeignKeyConstraint(["membro_id"], ["membro.id"], name=op.f("fk_ponto_membro_id")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ponto")),
    )
    op.create_index(op.f("ix_ponto_entrada"), "ponto", ["entrada"], unique=False)
    op.create_index(
        op.f("ix_ponto_membro_id_entrada"), "ponto", ["membro_id", "entrada"], unique=False
    )
    op.create_index(
        "uq_ponto_aberto",
        "ponto",
        ["membro_id"],
        unique=True,
        postgresql_where=sa.text("saida IS NULL"),
    )

    # Mesma proteção das outras tabelas: a API do Supabase não enxerga nada daqui.
    for tabela in ("formulario", "resposta", "noticia", "ponto"):
        op.execute(f"ALTER TABLE {tabela} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index("uq_ponto_aberto", table_name="ponto", postgresql_where=sa.text("saida IS NULL"))
    op.drop_index(op.f("ix_ponto_membro_id_entrada"), table_name="ponto")
    op.drop_index(op.f("ix_ponto_entrada"), table_name="ponto")
    op.drop_table("ponto")
    op.drop_index(op.f("ix_noticia_publicada_em_id"), table_name="noticia")
    op.drop_index(op.f("ix_noticia_autor_id"), table_name="noticia")
    op.drop_table("noticia")
    op.drop_index(op.f("ix_resposta_status_enviada_em"), table_name="resposta")
    op.drop_table("resposta")
    op.drop_table("formulario")
