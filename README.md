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

## Publicar na Vercel

A Vercel reconhece o FastAPI sozinha, pelo `pyproject.toml` (`app.main:app`). Basta importar este repositório em https://vercel.com/new ou rodar `vercel deploy` na raiz. Não há variável de ambiente obrigatória.
