"""estrategias, permissao de criar, mantos brancos e nobres"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "b3e5d0c47a21"
down_revision = "7c1a9e2b4d10"
branch_labels = None
depends_on = None

ESCOPOS_ANTES = "'ponto:bater', 'ponto:ver_todos', 'membros:cadastrar', 'membros:editar', 'membros:remover', 'cargos:gerenciar', 'formularios:gerenciar', 'formularios:avaliar', 'noticias:publicar'"
ESCOPOS_DEPOIS = f"{ESCOPOS_ANTES}, 'estrategias:criar'"
EXERCITOS_ANTES = "'targaryen', 'mantos_dourados'"
EXERCITOS_DEPOIS = f"{EXERCITOS_ANTES}, 'mantos_brancos', 'nobres'"


def _trocar_regra(tabela: str, nome: str, regra: str) -> None:
    op.drop_constraint(op.f(nome), tabela, type_="check")
    op.create_check_constraint(op.f(nome), tabela, regra)


def _regras(escopos: str, exercitos: str) -> None:
    _trocar_regra("cargo", "ck_cargo_escopos_conhecidos", f"escopos <@ ARRAY[{escopos}]::text[]")
    _trocar_regra(
        "membro",
        "ck_membro_exercito_conhecido",
        f"exercito IS NULL OR exercito IN ({exercitos})",
    )
    _trocar_regra(
        "pedido_acesso", "ck_pedido_acesso_exercito_conhecido", f"exercito IN ({exercitos})"
    )


def upgrade() -> None:
    _regras(ESCOPOS_DEPOIS, EXERCITOS_DEPOIS)
    # Ninguém dá uma permissão que o próprio cargo não tem. Sem isto, a permissão nova
    # nasceria sem dono e nem o líder conseguiria liberá-la.
    op.execute(
        "UPDATE cargo SET escopos = array_append(escopos, 'estrategias:criar') "
        "WHERE ordem = 1 AND NOT 'estrategias:criar' = ANY (escopos)"
    )
    op.create_table(
        "estrategia",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("nome", sa.Text(), nullable=False),
        sa.Column("descricao", sa.Text(), nullable=False),
        sa.Column("publico", sa.ARRAY(sa.Text()), nullable=False),
        sa.Column("plano", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("versao", sa.Integer(), server_default=sa.text("1"), nullable=False),
        sa.Column("autor_id", sa.BigInteger(), nullable=False),
        sa.Column(
            "criada_em", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.Column(
            "atualizada_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "char_length(nome) BETWEEN 3 AND 80", name=op.f("ck_estrategia_nome_tamanho")
        ),
        sa.CheckConstraint(
            f"publico <@ ARRAY['todos', {EXERCITOS_DEPOIS}]::text[]",
            name=op.f("ck_estrategia_publico_conhecido"),
        ),
        sa.ForeignKeyConstraint(["autor_id"], ["membro.id"], name=op.f("fk_estrategia_autor_id")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_estrategia")),
    )
    op.create_index(op.f("ix_estrategia_autor_id"), "estrategia", ["autor_id"], unique=False)
    op.create_index(
        op.f("ix_estrategia_criada_em_id"), "estrategia", ["criada_em", "id"], unique=False
    )
    op.execute("ALTER TABLE estrategia ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("estrategia")
    op.execute("UPDATE cargo SET escopos = array_remove(escopos, 'estrategias:criar')")
    op.execute("UPDATE membro SET exercito = NULL WHERE exercito IN ('mantos_brancos', 'nobres')")
    op.execute("DELETE FROM pedido_acesso WHERE exercito IN ('mantos_brancos', 'nobres')")
    _regras(ESCOPOS_ANTES, EXERCITOS_ANTES)
