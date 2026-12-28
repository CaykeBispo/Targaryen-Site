from alembic import context

# Todo módulo com tabela precisa ser importado aqui; senão o Alembic não a enxerga.
import app.acesso.modelos
import app.auditoria.modelos
import app.contas.modelos
import app.estrategias.modelos
import app.formularios.modelos
import app.limite
import app.noticias.modelos
import app.ponto.modelos  # noqa: F401
from app.banco import Base, motor

if motor is None:
    raise SystemExit("Preencha DATABASE_URL no arquivo .env antes de rodar as migrações.")

with motor.connect() as conexao:
    context.configure(connection=conexao, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
