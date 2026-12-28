"""papeis especificos do painel, notas internas e auditoria"""

import sqlalchemy as sa
from alembic import op

revision = "e8b2c4a91f70"
down_revision = "d4a7f1c93e58"
branch_labels = None
depends_on = None

ESCOPOS_ANTES = (
    "'ponto:bater', 'ponto:ver_todos', 'membros:cadastrar', 'membros:editar', "
    "'membros:remover', 'cargos:gerenciar', 'formularios:gerenciar', "
    "'formularios:avaliar', 'noticias:publicar', 'estrategias:criar'"
)
ESCOPOS_DEPOIS = (
    "'ponto:bater', 'ponto:ver_todos', 'ponto:encerrar', 'ponto:corrigir', 'ponto:relatorio', "
    "'membros:ver', 'membros:cadastrar', 'membros:editar_dados', 'membros:editar_cargo', "
    "'membros:editar_grupo', 'membros:resetar_senha', 'membros:notas', 'membros:remover', "
    "'membros:reativar', 'sessoes:encerrar', 'pedidos:ver', 'pedidos:liberar', 'pedidos:recusar', "
    "'cargos:criar', 'cargos:editar', 'cargos:permissoes', 'cargos:ordenar', 'cargos:apagar', "
    "'formularios:criar', 'formularios:editar', 'formularios:publicar', 'formularios:apagar', "
    "'formularios:avaliar', 'formularios:exportar', 'noticias:criar', 'noticias:editar', "
    "'noticias:apagar', 'estrategias:criar', 'estrategias:moderar', 'auditoria:ver'"
)

# O cargo que já tinha o papel largo ganha os papéis estreitos equivalentes.
EXPANSAO = {
    "ponto:bater": ["ponto:bater"],
    "ponto:ver_todos": ["ponto:ver_todos", "ponto:relatorio"],
    "membros:cadastrar": [
        "membros:ver",
        "membros:cadastrar",
        "membros:resetar_senha",
        "pedidos:ver",
        "pedidos:liberar",
        "pedidos:recusar",
    ],
    "membros:editar": [
        "membros:editar_dados",
        "membros:editar_cargo",
        "membros:editar_grupo",
        "membros:notas",
    ],
    "membros:remover": ["membros:remover"],
    "cargos:gerenciar": [
        "cargos:criar",
        "cargos:editar",
        "cargos:permissoes",
        "cargos:ordenar",
        "cargos:apagar",
    ],
    "formularios:gerenciar": [
        "formularios:criar",
        "formularios:editar",
        "formularios:publicar",
        "formularios:apagar",
    ],
    "formularios:avaliar": ["formularios:avaliar", "formularios:exportar"],
    "noticias:publicar": ["noticias:criar", "noticias:editar", "noticias:apagar"],
    "estrategias:criar": ["estrategias:criar"],
}

TODOS = [
    "ponto:bater",
    "ponto:ver_todos",
    "ponto:encerrar",
    "ponto:corrigir",
    "ponto:relatorio",
    "membros:ver",
    "membros:cadastrar",
    "membros:editar_dados",
    "membros:editar_cargo",
    "membros:editar_grupo",
    "membros:resetar_senha",
    "membros:notas",
    "membros:remover",
    "membros:reativar",
    "sessoes:encerrar",
    "pedidos:ver",
    "pedidos:liberar",
    "pedidos:recusar",
    "cargos:criar",
    "cargos:editar",
    "cargos:permissoes",
    "cargos:ordenar",
    "cargos:apagar",
    "formularios:criar",
    "formularios:editar",
    "formularios:publicar",
    "formularios:apagar",
    "formularios:avaliar",
    "formularios:exportar",
    "noticias:criar",
    "noticias:editar",
    "noticias:apagar",
    "estrategias:criar",
    "estrategias:moderar",
    "auditoria:ver",
]


def upgrade() -> None:
    op.add_column("membro", sa.Column("observacao", sa.Text(), nullable=True))
    op.create_table(
        "auditoria",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column(
            "quando",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("ator_id", sa.BigInteger(), nullable=True),
        sa.Column("ator_nome", sa.Text(), nullable=False),
        sa.Column("acao", sa.Text(), nullable=False),
        sa.Column("alvo", sa.Text(), nullable=False),
        sa.Column("detalhe", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(
            ["ator_id"], ["membro.id"], name=op.f("fk_auditoria_ator_id"), ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_auditoria")),
    )
    op.create_index(op.f("ix_auditoria_quando"), "auditoria", ["quando"])
    op.execute("ALTER TABLE auditoria ENABLE ROW LEVEL SECURITY")

    # A regra antiga sai antes de gravar os papéis novos; senão o banco recusa a troca.
    op.drop_constraint(op.f("ck_cargo_escopos_conhecidos"), "cargo", type_="check")
    op.drop_constraint(op.f("ck_cargo_primeiro_gerencia"), "cargo", type_="check")

    conexao = op.get_bind()
    cargos = conexao.execute(sa.text("SELECT id, ordem, escopos FROM cargo")).all()
    for cargo_id, ordem, escopos in cargos:
        novos: list[str] = []
        for antigo in escopos or []:
            novos.extend(EXPANSAO.get(antigo, [antigo] if antigo in TODOS else []))
        if ordem == 1:
            novos = list(TODOS)
        # Mantém a ordem da lista oficial e tira repetido.
        vistos = []
        for escopo in TODOS:
            if escopo in novos and escopo not in vistos:
                vistos.append(escopo)
        conexao.execute(
            sa.text("UPDATE cargo SET escopos = :escopos WHERE id = :id"),
            {"escopos": vistos, "id": cargo_id},
        )

    op.create_check_constraint(
        op.f("ck_cargo_escopos_conhecidos"),
        "cargo",
        f"escopos <@ ARRAY[{ESCOPOS_DEPOIS}]::text[]",
    )
    op.create_check_constraint(
        op.f("ck_cargo_primeiro_gerencia"),
        "cargo",
        "ordem <> 1 OR 'cargos:permissoes' = ANY (escopos)",
    )


def downgrade() -> None:
    conexao = op.get_bind()
    inverso = {
        "ponto:bater": "ponto:bater",
        "ponto:ver_todos": "ponto:ver_todos",
        "ponto:relatorio": "ponto:ver_todos",
        "membros:ver": "membros:cadastrar",
        "membros:cadastrar": "membros:cadastrar",
        "membros:resetar_senha": "membros:cadastrar",
        "pedidos:ver": "membros:cadastrar",
        "pedidos:liberar": "membros:cadastrar",
        "pedidos:recusar": "membros:cadastrar",
        "membros:editar_dados": "membros:editar",
        "membros:editar_cargo": "membros:editar",
        "membros:editar_grupo": "membros:editar",
        "membros:notas": "membros:editar",
        "membros:remover": "membros:remover",
        "cargos:criar": "cargos:gerenciar",
        "cargos:editar": "cargos:gerenciar",
        "cargos:permissoes": "cargos:gerenciar",
        "cargos:ordenar": "cargos:gerenciar",
        "cargos:apagar": "cargos:gerenciar",
        "formularios:criar": "formularios:gerenciar",
        "formularios:editar": "formularios:gerenciar",
        "formularios:publicar": "formularios:gerenciar",
        "formularios:apagar": "formularios:gerenciar",
        "formularios:avaliar": "formularios:avaliar",
        "formularios:exportar": "formularios:avaliar",
        "noticias:criar": "noticias:publicar",
        "noticias:editar": "noticias:publicar",
        "noticias:apagar": "noticias:publicar",
        "estrategias:criar": "estrategias:criar",
    }
    antigos = [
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
    ]
    op.drop_constraint(op.f("ck_cargo_escopos_conhecidos"), "cargo", type_="check")
    op.drop_constraint(op.f("ck_cargo_primeiro_gerencia"), "cargo", type_="check")
    for cargo_id, ordem, escopos in conexao.execute(
        sa.text("SELECT id, ordem, escopos FROM cargo")
    ):
        juntos = []
        for escopo in escopos or []:
            pai = inverso.get(escopo)
            if pai and pai not in juntos:
                juntos.append(pai)
        if ordem == 1 and "cargos:gerenciar" not in juntos:
            juntos.append("cargos:gerenciar")
        conexao.execute(
            sa.text("UPDATE cargo SET escopos = :escopos WHERE id = :id"),
            {"escopos": [e for e in antigos if e in juntos], "id": cargo_id},
        )

    op.create_check_constraint(
        op.f("ck_cargo_escopos_conhecidos"),
        "cargo",
        f"escopos <@ ARRAY[{ESCOPOS_ANTES}]::text[]",
    )
    op.create_check_constraint(
        op.f("ck_cargo_primeiro_gerencia"),
        "cargo",
        "ordem <> 1 OR 'cargos:gerenciar' = ANY (escopos)",
    )

    op.drop_index(op.f("ix_auditoria_quando"), table_name="auditoria")
    op.drop_table("auditoria")
    op.drop_column("membro", "observacao")
