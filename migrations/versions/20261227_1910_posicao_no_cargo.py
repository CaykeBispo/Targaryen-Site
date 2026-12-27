"""ordem dos membros dentro do cargo"""

import sqlalchemy as sa
from alembic import op

revision = "d4a7f1c93e58"
down_revision = "b3e5d0c47a21"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("membro", sa.Column("posicao", sa.Integer(), nullable=True))
    op.create_check_constraint(op.f("ck_membro_posicao_positiva"), "membro", "posicao >= 1")


def downgrade() -> None:
    op.drop_constraint(op.f("ck_membro_posicao_positiva"), "membro", type_="check")
    op.drop_column("membro", "posicao")
