# Targaryen-Site

Site da marca Targaryen. A página fica em `site/` e é entregue por um servidor Python (FastAPI), pronto para publicar na Vercel.

## Rodar no seu computador

Precisa do [uv](https://docs.astral.sh/uv/) instalado.

```bash
uv sync              # instala as bibliotecas
uv run fastapi dev   # liga o servidor em http://127.0.0.1:8000
```

- `/` mostra a página.
- `/api/saude` responde `{"status": "ok"}`.
- `/docs` mostra a documentação da API (só no desenvolvimento).

## Ligar o banco (Supabase)

1. Copie `.env.example` para `.env` e preencha `DATABASE_URL` com o endereço do Supabase (botão Connect, Transaction pooler, porta 6543).
2. Crie as tabelas e o primeiro líder:

```bash
uv run alembic upgrade head
uv run python -m app.comandos criar-lider
```

Se o líder esquecer a senha, gere uma provisória com `uv run python -m app.comandos nova-senha`. Para os outros membros, isso se faz no painel.

Sem `DATABASE_URL` as páginas abrem, mas o login responde 503.

## Conferir

```bash
uv run ruff check .
uv run pytest
npm run lint           # ESLint
npm run format:check   # Prettier (npm run format conserta)
```

## Conferência automática antes do commit

Precisa do [Node.js](https://nodejs.org/) 22.22.1 ou mais novo, além do uv. Uma vez por máquina:

```bash
uv sync
npm install   # também liga o hook (husky)
```

A cada `git commit`, só os arquivos do commit são conferidos:

- Python: ruff, pelo pre-commit. Se ele consertar algo, o commit para; confira, rode `git add` e faça o commit de novo.
- JavaScript, HTML, CSS, JSON, YAML e Markdown: ESLint e Prettier, pelo lint-staged. O que dá para consertar já entra no commit; erro de lint sem conserto automático para o commit.

Não rode `pre-commit install`: quem chama o pre-commit é o husky. Ao atualizar o ruff, mude a versão no `uv.lock` e no `.pre-commit-config.yaml` juntas.

Os testes de dados precisam de `DATABASE_URL_TESTE`: um Postgres no seu computador, com nome terminado em `_teste`. Eles apagam tudo nesse banco. Sem a variável, são pulados. Acrescente `?options=-ctimezone%3DUTC` ao endereço, para o banco responder no mesmo fuso do Supabase.

## Conferência nos pull requests

O GitHub Actions (`.github/workflows/verificacoes.yml`) roda ESLint, Prettier, ruff e pytest em todo pull request, com um Postgres descartável para os testes de dados.

## Publicar na Vercel

A Vercel reconhece o FastAPI sozinha, pelo `pyproject.toml` (`app.main:app`). Basta importar este repositório em https://vercel.com/new ou rodar `vercel deploy` na raiz. Para o login funcionar, cadastre `DATABASE_URL` nas variáveis do projeto, só no ambiente Production.
