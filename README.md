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
```

## Publicar na Vercel

A Vercel reconhece o FastAPI sozinha, pelo `pyproject.toml` (`app.main:app`). Basta importar este repositório em https://vercel.com/new ou rodar `vercel deploy` na raiz. Não há variável de ambiente obrigatória.
