"""pedido de acesso, discord e exercito"""

import sqlalchemy as sa
from alembic import op

revision = "7c1a9e2b4d10"
down_revision = "5442b59e4ff0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("membro", sa.Column("discord", sa.Text(), nullable=True))
    op.add_column("membro", sa.Column("exercito", sa.Text(), nullable=True))
    op.add_column(
        "membro",
        sa.Column(
            "origem",
            sa.Text(),
            server_default=sa.text("'cadastro_admin'"),
            nullable=False,
        ),
    )
    op.create_check_constraint(
        op.f("ck_membro_exercito_conhecido"),
        "membro",
        "exercito IS NULL OR exercito IN ('targaryen', 'mantos_dourados')",
    )
    op.create_check_constraint(
        op.f("ck_membro_origem_conhecida"),
        "membro",
        "origem IN ('cadastro_admin', 'pedido_acesso')",
    )

    op.create_table(
        "pedido_acesso",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("nome_rp", sa.Text(), nullable=False),
        sa.Column("discord", sa.Text(), nullable=False),
        sa.Column("senha_hash", sa.Text(), nullable=False),
        sa.Column("exercito", sa.Text(), nullable=False),
        sa.Column("status", sa.Text(), server_default="pendente", nullable=False),
        sa.Column(
            "jurado_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("analisado_em", sa.DateTime(timezone=True), nullable=True),
        sa.Column("analisado_por", sa.BigInteger(), nullable=True),
        sa.Column("motivo_recusa", sa.Text(), nullable=True),
        sa.Column("membro_id", sa.BigInteger(), nullable=True),
        sa.CheckConstraint(
            "exercito IN ('targaryen', 'mantos_dourados')",
            name=op.f("ck_pedido_acesso_exercito_conhecido"),
        ),
        sa.CheckConstraint(
            "status IN ('pendente', 'aprovado', 'recusado')",
            name=op.f("ck_pedido_acesso_status_conhecido"),
        ),
        sa.ForeignKeyConstraint(
            ["analisado_por"], ["membro.id"], name=op.f("fk_pedido_acesso_analisado_por")
        ),
        sa.ForeignKeyConstraint(
            ["membro_id"], ["membro.id"], name=op.f("fk_pedido_acesso_membro_id")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_pedido_acesso")),
    )
    op.create_index(
        "uq_pedido_acesso_nome_pendente",
        "pedido_acesso",
        [sa.literal_column("lower(nome_rp)")],
        unique=True,
        postgresql_where=sa.text("status = 'pendente'"),
    )
    op.create_index(
        "uq_pedido_acesso_discord_pendente",
        "pedido_acesso",
        ["discord"],
        unique=True,
        postgresql_where=sa.text("status = 'pendente'"),
    )
    op.create_index(
        "ix_pedido_acesso_status_jurado_em",
        "pedido_acesso",
        ["status", "jurado_em"],
        unique=False,
    )

    op.create_table(
        "historico_exercito",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("membro_id", sa.BigInteger(), nullable=False),
        sa.Column("exercito_anterior", sa.Text(), nullable=True),
        sa.Column("exercito_novo", sa.Text(), nullable=True),
        sa.Column("alterado_por", sa.BigInteger(), nullable=False),
        sa.Column(
            "alterado_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["alterado_por"], ["membro.id"], name=op.f("fk_historico_exercito_alterado_por")
        ),
        sa.ForeignKeyConstraint(
            ["membro_id"], ["membro.id"], name=op.f("fk_historico_exercito_membro_id")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_historico_exercito")),
    )
    op.create_index(
        op.f("ix_historico_exercito_membro_id"),
        "historico_exercito",
        ["membro_id"],
        unique=False,
    )

    # Cargos de recruta: só nascem se a casa já tiver hierarquia.
    op.execute(
        """
        INSERT INTO cargo (nome, ordem, escopos)
        SELECT 'Recruta Targaryen', COALESCE((SELECT MAX(ordem) FROM cargo), 0) + 1,
               ARRAY['ponto:bater']
        WHERE EXISTS (SELECT 1 FROM cargo)
          AND NOT EXISTS (
            SELECT 1 FROM cargo WHERE lower(nome) = lower('Recruta Targaryen')
          )
        """
    )
    op.execute(
        """
        INSERT INTO cargo (nome, ordem, escopos)
        SELECT 'Recruta dos Mantos Dourados', COALESCE((SELECT MAX(ordem) FROM cargo), 0) + 1,
               ARRAY['ponto:bater']
        WHERE EXISTS (SELECT 1 FROM cargo)
          AND NOT EXISTS (
            SELECT 1 FROM cargo WHERE lower(nome) = lower('Recruta dos Mantos Dourados')
          )
        """
    )

    for tabela in ("pedido_acesso", "historico_exercito"):
        op.execute(f"ALTER TABLE {tabela} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index(op.f("ix_historico_exercito_membro_id"), table_name="historico_exercito")
    op.drop_table("historico_exercito")
    op.drop_index("ix_pedido_acesso_status_jurado_em", table_name="pedido_acesso")
    op.drop_index(
        "uq_pedido_acesso_discord_pendente",
        table_name="pedido_acesso",
        postgresql_where=sa.text("status = 'pendente'"),
    )
    op.drop_index(
        "uq_pedido_acesso_nome_pendente",
        table_name="pedido_acesso",
        postgresql_where=sa.text("status = 'pendente'"),
    )
    op.drop_table("pedido_acesso")
    op.drop_constraint(op.f("ck_membro_origem_conhecida"), "membro", type_="check")
    op.drop_constraint(op.f("ck_membro_exercito_conhecido"), "membro", type_="check")
    op.drop_column("membro", "origem")
    op.drop_column("membro", "exercito")
    op.drop_column("membro", "discord")
