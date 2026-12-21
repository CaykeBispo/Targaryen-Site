# Targaryen-Site

Site da marca Targaryen. Hoje está no ar só a página inicial "Em construção"; o site completo ainda vai ser feito.

Repositório: https://github.com/CaykeBispo/Targaryen-Site (branch `main`)

## Estado atual

- `site/index.html`: página "Em construção", pronta.
- `app/`: servidor Python (FastAPI) que entrega a pasta `site/` e responde `GET /api/saude`. Sem banco de dados e sem login.
- `tests/`: testes do servidor (pytest).
- `CONTRATO-API.md`: o que a API oferece. Código e contrato mudam juntos.
- Vercel: CLI, plugin e MCP configurados na máquina; time `TARGARYEN`. O projeto ainda não foi publicado nem vinculado.

## Em andamento

- Publicar na Vercel (importar o repositório ou `vercel deploy`), quando o dono pedir.
- Definir o conteúdo do site completo (seções, textos, contato, redes sociais, data de lançamento). Nada disso foi informado ainda.
- O MCP do Chrome DevTools foi configurado no escopo do usuário para conferir as páginas no navegador.

## Tecnologia

- Página: HTML, CSS e JavaScript em um arquivo só (`site/index.html`), sem etapa de build. Mantenha assim enquanto for uma página única; se o site ganhar várias páginas, reavalie antes de crescer o arquivo.
- Servidor: Python 3.12+, FastAPI 0.168+, bibliotecas instaladas com `uv` (`pyproject.toml` e `uv.lock`). Todo código de servidor é Python, seguindo a skill `criar-backend-site`.
- Rodar: `uv sync` e depois `uv run fastapi dev`; a página abre em http://127.0.0.1:8000.
- Conferir: `uv run ruff check .` e `uv run pytest`.
- A Vercel detecta o FastAPI pelo `pyproject.toml` (`[tool.vercel] entrypoint = "app.main:app"`). Não há `vercel.json`.

## Identidade visual

A ideia é o ovo de dragão que ainda não chocou: escamas escuras, rachadura em brasa e fagulhas subindo.

Cores (variáveis CSS em `:root` no `site/index.html`):

| Variável | Código | Uso |
|---|---|---|
| `--obsidiana` | `#0b0908` | fundo |
| `--carvao` | `#17110f` | apoio escuro |
| `--sangue` | `#8c0f16` | vermelho da casa |
| `--brasa` | `#e2382b` | destaque, rachadura |
| `--ouro` | `#c9a24b` | fios e marca |
| `--osso` | `#efe6d8` | texto |
| `--cinza` | `#b5a898` | texto secundário |

Fontes: Cinzel (títulos e marca) e Spectral (texto), carregadas do Google Fonts.

O ovo e as fagulhas são desenho próprio (SVG e canvas). Não use o brasão, o lema nem imagens oficiais de *Game of Thrones* / *House of the Dragon*.

## Regras ao mexer

- Texto do site em português do Brasil.
- Comece pelo celular (390 px) e amplie; nada pode rolar para o lado.
- Cores, fontes e espaços ficam nas variáveis CSS, não soltos pelo código.
- Não invente dados do negócio (telefone, endereço, datas, números). O que faltar vira marcador visível, como `[TELEFONE]`.
- Animações respeitam `prefers-reduced-motion`.
- Antes de dizer que terminou, confira a página por print em 1440, 768, 390 e 320 px.
- Commit e push só quando o dono pedir.

## Como conferir por print

O Chrome headless no Windows não aceita janela com menos de ~500 px de largura, então um print direto em 390 px sai errado. Para larguras de celular, abra a página dentro de um `<iframe>` com a largura desejada e fotografe essa moldura, ou use o MCP do Chrome DevTools com emulação de dispositivo.
