"""contas e sessao"""

import sqlalchemy as sa
from alembic import op

revision = "48de06c71792"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "cargo",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("nome", sa.Text(), nullable=False),
        sa.Column("ordem", sa.Integer(), nullable=False),
        sa.Column("escopos", sa.ARRAY(sa.Text()), nullable=False),
        sa.Column(
            "criado_em", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint(
            "escopos <@ ARRAY['ponto:bater', 'ponto:ver_todos', 'membros:cadastrar', 'membros:editar', 'membros:remover', 'cargos:gerenciar', 'formularios:gerenciar', 'formularios:avaliar', 'noticias:publicar']::text[]",
            name=op.f("ck_cargo_escopos_conhecidos"),
        ),
        sa.CheckConstraint(
            "ordem <> 1 OR 'cargos:gerenciar' = ANY (escopos)",
            name=op.f("ck_cargo_primeiro_gerencia"),
        ),
        sa.CheckConstraint("ordem >= 1", name=op.f("ck_cargo_ordem_positiva")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_cargo")),
        sa.UniqueConstraint("ordem", name=op.f("uq_cargo_ordem")),
    )
    op.create_index("uq_cargo_nome", "cargo", [sa.literal_column("lower(nome)")], unique=True)
    op.create_table(
        "tentativa",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("chave", sa.Text(), nullable=False),
        sa.Column(
            "criado_em", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_tentativa")),
    )
    op.create_index(
        op.f("ix_tentativa_chave_criado_em"), "tentativa", ["chave", "criado_em"], unique=False
    )
    op.create_table(
        "membro",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("nome", sa.Text(), nullable=False),
        sa.Column("usuario", sa.Text(), nullable=False),
        sa.Column("senha_hash", sa.Text(), nullable=False),
        sa.Column(
            "senha_provisoria", sa.Boolean(), server_default=sa.text("false"), nullable=False
        ),
        sa.Column("cargo_id", sa.BigInteger(), nullable=False),
        sa.Column(
            "desde", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.Column("desligado_em", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "usuario ~ '^[a-z0-9.-]{3,30}$'", name=op.f("ck_membro_usuario_formato")
        ),
        sa.ForeignKeyConstraint(["cargo_id"], ["cargo.id"], name=op.f("fk_membro_cargo_id")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_membro")),
    )
    op.create_index(op.f("ix_membro_cargo_id"), "membro", ["cargo_id"], unique=False)
    op.create_index(
        "uq_membro_usuario_ativo",
        "membro",
        ["usuario"],
        unique=True,
        postgresql_where=sa.text("desligado_em IS NULL"),
    )
    op.create_table(
        "sessao",
        sa.Column("codigo_hash", sa.Text(), nullable=False),
        sa.Column("membro_id", sa.BigInteger(), nullable=False),
        sa.Column("expira_em", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["membro_id"], ["membro.id"], name=op.f("fk_sessao_membro_id"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("codigo_hash", name=op.f("pk_sessao")),
    )
    op.create_index(op.f("ix_sessao_membro_id"), "sessao", ["membro_id"], unique=False)

    # O Supabase abre as tabelas do schema public na API dele. Com RLS ligado e nenhuma
    # liberação, só o dono das tabelas (o nosso servidor) enxerga alguma coisa.
    for tabela in ("cargo", "membro", "sessao", "tentativa", "alembic_version"):
        op.execute(f"ALTER TABLE {tabela} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.execute("ALTER TABLE alembic_version DISABLE ROW LEVEL SECURITY")
    op.drop_index(op.f("ix_sessao_membro_id"), table_name="sessao")
    op.drop_table("sessao")
    op.drop_index(
        "uq_membro_usuario_ativo",
        table_name="membro",
        postgresql_where=sa.text("desligado_em IS NULL"),
    )
    op.drop_index(op.f("ix_membro_cargo_id"), table_name="membro")
    op.drop_table("membro")
    op.drop_index(op.f("ix_tentativa_chave_criado_em"), table_name="tentativa")
    op.drop_table("tentativa")
    op.drop_index("uq_cargo_nome", table_name="cargo")
    op.drop_table("cargo")
