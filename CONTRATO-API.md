# Contrato da API

O combinado entre as páginas do site e o servidor. Código e contrato mudam juntos.

Todo erro vem no mesmo formato:

```json
{ "erro": { "codigo": "NAO_ENCONTRADO", "mensagem": "...", "campos": {} } }
```

## Checagem de saúde

GET /api/saude (público)
Usado em: monitoramento, para saber se o servidor está de pé

Sucesso 200: { "status": "ok" }

## Sessão

Sessão por cookie `HttpOnly`, válida por 14 dias e renovada com o uso. Pedido de gravação vindo de outro site é recusado com 403 `ORIGEM_RECUSADA`. Enquanto o banco não estiver configurado, estas operações respondem 503 `SEM_BANCO`.

### Entrar

POST /api/sessao (público)
Usado em: `entrar.html`

Envia: `{ "usuario": "rhaegon", "senha": "..." }`
O campo `usuario` aceita o usuário de login ou o nome na casa, sem diferenciar maiúsculas.
Sucesso 200: `{ "membro": Membro, "escopos": ["ponto:bater", "..."], "trocar_senha": false }` e define o cookie de sessão
Erro 401 `LOGIN_INVALIDO`: usuário ou senha não conferem (mesma mensagem para os dois casos)
Outros: 422 campo faltando, 429 muitas tentativas (8 por usuário ou 50 por endereço de internet, a cada 15 minutos)

Pedido pendente não abre sessão.

Na demonstração não há senha: `exemplo.js` aceita `{ "cargo_id": 5 }` e entra como o primeiro membro daquele cargo. Isso não faz parte do contrato do servidor.

### Quem está logado

GET /api/sessao (exige login)
Usado em: todas as páginas, para trocar "Entrar" por "Painel", e na abertura do painel

Sucesso 200: o mesmo corpo de "Entrar"
Erro 401 `NAO_AUTENTICADO`: sem sessão, sessão vencida ou membro desligado

### Sair

DELETE /api/sessao (público: sem sessão também responde 204)
Sucesso 204

### Trocar a própria senha

POST /api/sessao/senha (exige login)
Usado em: `painel.html`, no menu e na primeira entrada com a senha provisória

Envia: `{ "senha_atual": "...", "senha_nova": "..." }`
Regras: senha nova de 10 a 128 letras e diferente da atual
Sucesso 204: encerra os logins em outros aparelhos e mantém este
Erro 422: `campos` com `senha_atual` ou `senha_nova`

`trocar_senha: true` quer dizer que a pessoa ainda usa a senha provisória. Até trocar, as outras operações do painel respondem 403 `TROCAR_SENHA`.

## Páginas

A pasta `site/` é entregue a partir de `/`: `index.html`, `noticias.html`, `membros.html`, `formularios.html`, `entrar.html`, `painel.html` e as pastas `css/`, `js/` e `img/`. Endereço que não existe devolve 404.

---

# Operações da casa

Tudo abaixo está pronto no servidor. Para ver as telas sem servidor nem banco, `site/js/config.js` com `demonstracao: true` usa as respostas de exemplo de `site/js/exemplo.js`.

Regras gerais:

- Datas em ISO 8601 com fuso (`2026-12-21T14:37:00-03:00`). Durações em minutos (número inteiro).
- Sem sessão: 401 `NAO_AUTENTICADO`. Sem a permissão pedida: 403 `SEM_PERMISSAO`. Campo errado: 422 `VALIDACAO`, com o texto de cada campo em `campos`. Muitas tentativas: 429.
- `id` numérico vai de 1 a 9007199254740991; fora disso, 422.
- Hierarquia: além da permissão, ninguém mexe em membro ou cargo acima do seu (`ordem` menor), nem coloca alguém em um cargo acima do seu. Resposta: 403 `SEM_PERMISSAO`.
- O dia vira à meia-noite de Brasília.
- A tela esconde o que o cargo não pode fazer, mas isso é só conforto. Quem decide é o servidor, em toda operação.

## Permissões (escopos)

Cada cargo tem uma lista de escopos. O membro herda os do seu cargo.

Cada código é um papel estreito. O cargo junta só o que aquela função precisa.

| Escopo                  | Libera                                                 |
| ----------------------- | ------------------------------------------------------ |
| `ponto:bater`           | entrar e sair de serviço, ver os próprios registros    |
| `ponto:ver_todos`       | ver os registros de qualquer membro                    |
| `ponto:encerrar`        | fechar o ponto aberto de outra pessoa                  |
| `ponto:corrigir`        | ajustar entrada e saída de um registro                 |
| `ponto:relatorio`       | ver horas somadas por pessoa e exportar                |
| `membros:ver`           | ver Discord, usuário, origem e nota na ficha do painel |
| `membros:cadastrar`     | incluir membro                                         |
| `membros:editar_dados`  | mudar nome, usuário e Discord                          |
| `membros:editar_cargo`  | promover ou rebaixar                                   |
| `membros:editar_grupo`  | corrigir o grupo                                       |
| `membros:resetar_senha` | gerar senha provisória                                 |
| `membros:notas`         | escrever observação interna                            |
| `membros:remover`       | desligar membro                                        |
| `membros:reativar`      | ver desligados e trazer de volta                       |
| `sessoes:encerrar`      | derrubar o login de um membro                          |
| `pedidos:ver`           | ler a fila de pedidos de acesso                        |
| `pedidos:liberar`       | aceitar o pedido                                       |
| `pedidos:recusar`       | recusar o pedido                                       |
| `cargos:criar`          | criar ou duplicar cargo                                |
| `cargos:editar`         | renomear cargo                                         |
| `cargos:permissoes`     | mudar os papéis de um cargo                            |
| `cargos:ordenar`        | mudar a hierarquia e a ordem das pessoas               |
| `cargos:apagar`         | apagar cargo vazio                                     |
| `formularios:criar`     | criar ou duplicar formulário                           |
| `formularios:editar`    | mudar perguntas e textos                               |
| `formularios:publicar`  | abrir ou fechar no site                                |
| `formularios:apagar`    | apagar formulário                                      |
| `formularios:avaliar`   | ler, aprovar e recusar formulários recebidos           |
| `formularios:exportar`  | baixar as respostas                                    |
| `noticias:criar`        | publicar notícia                                       |
| `noticias:editar`       | corrigir notícia                                       |
| `noticias:apagar`       | apagar notícia                                         |
| `estrategias:criar`     | montar estratégias e escolher quem vê cada uma         |
| `estrategias:moderar`   | ver e corrigir planos publicados de qualquer membro    |
| `auditoria:ver`         | ler o registro do que a administração fez              |

Os nomes mostrados na tela ficam em `site/js/conteudo.js`.

## Formatos usados em várias respostas

```json
Membro:  { "id": 3, "nome": "Rhaegon", "cargo": { "id": 3, "nome": "Comandante", "ordem": 3 }, "desde": "2026-09-16T15:00:00-03:00", "em_servico": true, "exercito": "targaryen" }
Cargo:   { "id": 3, "nome": "Comandante", "ordem": 3, "escopos": ["ponto:bater", "ponto:ver_todos"], "membros": 2 }
Notícia: { "id": 1, "titulo": "...", "resumo": "...", "corpo": "...", "autor": "Rhaegon", "publicada_em": "2026-12-20T18:00:00-03:00" }
Formulário: { "id": "exercito", "titulo": "Alistamento no exército", "descricao": "...", "botao": "Enviar alistamento", "icone": "espada", "ativo": true, "campos": [Pergunta] }
Pergunta:   { "id": "personagem", "tipo": "texto", "rotulo": "Nome do personagem", "ajuda": "", "obrigatorio": true, "max": 120, "opcoes": ["..."] }
Ponto:   { "id": 41, "membro": { "id": 3, "nome": "Rhaegon" }, "entrada": "...", "saida": "..." , "minutos": 88 }
```

`tipo` da pergunta: `texto` (uma linha, até 120 letras), `texto-longo` (até 1500) ou `escolha` (só então vem `opcoes`). `icone` é um dos nomes de `iconesDeFormulario` em `site/js/conteudo.js`.

`ordem` é a posição do cargo na hierarquia (1 é o primeiro). `saida` é `null` enquanto o membro está em serviço.
`exercito` é `"targaryen"`, `"mantos_dourados"`, `"mantos_brancos"`, `"nobres"` ou `null` (membro antigo ainda sem grupo; na tela o campo se chama "Grupo"). Discord, usuário e senha não saem na lista pública.

## Parte aberta

### Números da casa

GET /api/resumo (público)
Usado em: início
Sucesso 200: `{ "membros": 16, "em_servico": 4 }`

### Listar notícias

GET /api/noticias?pagina=1 (público)
Usado em: início, `noticias.html` e painel
Sucesso 200: `{ "itens": [Notícia sem "corpo"], "pagina": 1, "total_paginas": 2, "total": 5 }`, da mais nova para a mais antiga, 4 por página. Página além do fim devolve a última

### Ler uma notícia

GET /api/noticias/{id} (público)
Sucesso 200: Notícia
Erro 404

### Listar membros

GET /api/membros (público)
Usado em: `membros.html` e painel
Sucesso 200: `{ "itens": [Membro] }`, ordenado por `cargo.ordem`, depois pela ordem escolhida dentro do cargo. Quem ainda não tem lugar escolhido vem no fim, por nome

A resposta pública traz só o que aparece no site. O usuário de login nunca sai aqui. O exército aparece quando já foi definido.

### Consultar o nome na entrada

POST /api/acesso/consultar (público)
Usado em: `entrar.html`

Envia: `{ "nome": "Vaelor Targaryen" }`
Sucesso 200: `{ "situacao": "membro" | "desconhecido" | "pendente" | "recusado", "nome_rp": "...", "exercito": "targaryen", "motivo": "...", "pode_pedir": false }`
Não devolve senha, hash, Discord nem lista de membros. `motivo` só vem na recusa. `pode_pedir` fica verdadeiro quando um nome desconhecido, ou uma recusa com mais de 24 horas, pode abrir um pedido novo.
Outros: 422, 429 (10 por nome ou 30 por endereço a cada 15 minutos)

### Enviar pedido de acesso

POST /api/acesso/pedidos (público)
Usado em: `entrar.html`, depois do juramento

Envia: `{ "nome_rp": "...", "discord": "...", "senha": "...", "exercito": "targaryen" | "mantos_dourados" | "mantos_brancos" | "nobres", "juramento": true }`
Regras: nome de 2 a 60 letras; Discord de 2 a 40; senha de 10 a 128; juramento precisa ser `true`
Sucesso 201: `{ "id": 4, "status": "pendente", "nome_rp": "...", "exercito": "targaryen" }`
Erro 422: `campos` com `nome_rp`, `discord`, `senha`, `exercito` ou `juramento`
Erro 409: nome ou Discord já em pedido pendente, ou recusa ainda dentro das 24 horas
Outros: 429 (8 por endereço a cada 15 minutos)

O pedido pendente não cria membro, não abre sessão e não aparece em Membros. A senha fica só como hash.

### Listar formulários abertos

GET /api/formularios (público)
Usado em: `index.html` e `formularios.html`
Sucesso 200: `{ "itens": [Formulário] }`, só os que têm `ativo: true`, na ordem em que foram criados

### Enviar formulário

POST /api/formularios/{formulario_id}/respostas (público)
Usado em: `formularios.html`

Envia: `{ "respostas": { "personagem": "...", "motivo": "..." } }` (a chave é o `id` do campo)
Regras: campos obrigatórios preenchidos; cada campo respeita o `max` de letras; campo de escolha só aceita uma das opções
Sucesso 201: `{ "id": 12, "status": "pendente" }`
Erro 422: `campos` com a chave de cada campo errado
Outros: 404 formulário não existe ou está fechado, 429 muitas tentativas (10 por endereço de internet a cada 15 minutos)

O servidor guarda o rótulo de cada campo junto com a resposta, para a avaliação continuar legível se o formulário mudar depois.

## Painel (exige login)

### Resumo da visão geral

GET /api/painel/resumo
Sucesso 200:

```json
{
  "membros": 16,
  "em_servico": [{ "id": 3, "nome": "Rhaegon", "cargo": "Comandante", "entrada": "..." }],
  "minutos_semana": 8115,
  "respostas_pendentes": 3,
  "pedidos_pendentes": 1,
  "servico_por_dia": [{ "dia": "2026-12-15T00:00:00-03:00", "minutos": 1290, "membros": 9 }],
  "membros_por_cargo": [{ "cargo": "Líder da Casa", "total": 1 }],
  "membros_por_semana": [{ "ate": "2026-11-02T23:59:59-03:00", "total": 6 }]
}
```

`servico_por_dia` traz os últimos 7 dias, do mais antigo para hoje; cada registro conta no dia em que a pessoa entrou. `membros_por_semana` traz as últimas 8 semanas. `respostas_pendentes` vem `null` para quem não tem `formularios:avaliar`. `pedidos_pendentes` vem `null` para quem não tem `pedidos:ver`. `sem_grupo` vem `null` para quem não tem `membros:ver`. `servico_longo` conta pontos abertos há mais de 8 horas e vem `null` sem `ponto:ver_todos` nem `ponto:encerrar`. `membros_por_grupo` soma a casa por grupo.

### Ponto

GET /api/ponto/atual (`ponto:bater`)
Sucesso 200: `{ "aberto": { "id": 41, "entrada": "..." } }` ou `{ "aberto": null }`

POST /api/ponto/entrada (`ponto:bater`)
Sucesso 201: `{ "id": 41, "entrada": "..." }`
Erro 409: já está em serviço

POST /api/ponto/saida (`ponto:bater`)
Sucesso 200: `{ "id": 41, "entrada": "...", "saida": "...", "minutos": 88 }`
Erro 409: não está em serviço

GET /api/ponto?membro_id=&de=&ate= (`ponto:bater`; para ver outro membro ou `todos`, `ponto:ver_todos`)
Sem `membro_id`, devolve os registros de quem pediu. `de` e `ate` são datas ISO; com filtro, a lista vai até 200 registros.
Sucesso 200: `{ "itens": [Ponto] }`, os 40 mais recentes quando não há filtro de data

GET /api/ponto/relatorio?de=&ate= (`ponto:relatorio`)
Sucesso 200: `{ "de": "...", "ate": "...", "minutos": 120, "itens": [ { "membro_id": 3, "nome": "Rhaegon", "cargo": "Comandante", "grupo": "targaryen", "minutos": 88, "registros": 2 } ] }`

POST /api/ponto/{id}/encerrar (`ponto:encerrar`)
Sucesso 200: o registro fechado
Erro 409: já estava fechado

PATCH /api/ponto/{id} (`ponto:corrigir`)
Envia: `{ "entrada": "...", "saida": "..." }` (`saida` pode ser `null` para reabrir)
Sucesso 200: o registro
Erro 409: reabrir quando a pessoa já tem outro ponto aberto

O horário de entrada e de saída é sempre o do servidor. O navegador não manda hora.

### Membros

POST /api/membros (`membros:cadastrar`)
Envia: `{ "nome": "...", "usuario": "...", "cargo_id": 6 }`
Regras: nome de 2 a 60 letras; usuário de 3 a 30 (minúsculas, números, ponto, traço), único; cargo existente
Sucesso 201: Membro com `"senha_provisoria": "abcd-efgh-jkmn"`. Ela só aparece nesta resposta; o membro troca no primeiro acesso
Erro 422: `campos` com `nome`, `usuario` (inclusive quando já existe) ou `cargo_id`

POST /api/membros/{id}/senha (`membros:resetar_senha`)
Para quem esqueceu a senha. Sem corpo
Sucesso 200: `{ "usuario": "daemon", "senha_provisoria": "abcd-efgh-jkmn" }`. A senha antiga deixa de valer e os logins da pessoa caem
Erro 409: a própria senha se troca em "Trocar a própria senha"

PATCH /api/membros/{id} (`membros:editar_cargo`)
Envia: `{ "cargo_id": 4 }`
Sucesso 200: Membro
Erro 409: a casa ficaria sem ninguém no primeiro cargo

DELETE /api/membros/{id} (`membros:remover`)
Sucesso 204: a pessoa perde o acesso na hora e o ponto aberto é fechado. Ponto e notícias continuam no histórico, e o usuário fica livre para outra pessoa
Erro 409: não pode remover a si mesmo

GET /api/painel/membros (`membros:ver`)
Usado em: painel, lista de membros
Sucesso 200: `{ "itens": [ { Membro, "discord": "...", "origem": "cadastro_admin" | "pedido_acesso", "usuario": "...", "observacao": "..." } ] }`
Discord, usuário e nota só aparecem aqui, nunca na página pública.

PATCH /api/membros/{id}/dados (`membros:editar_dados`)
Envia: `{ "nome": "...", "usuario": "...", "discord": "...", "limpar_discord": false }`
Sucesso 200: Membro

PATCH /api/membros/{id}/nota (`membros:notas`)
Envia: `{ "observacao": "..." }`
Sucesso 200: `{ "id": 3, "observacao": "..." }`

POST /api/membros/{id}/sessoes/encerrar (`sessoes:encerrar`)
Sucesso 204

GET /api/painel/desligados (`membros:reativar`)
Sucesso 200: `{ "itens": [ { "id": 9, "nome": "...", "usuario": "...", "cargo": Cargo, "exercito": "...", "desligado_em": "..." } ] }`

POST /api/membros/{id}/reativar (`membros:reativar`)
Envia: `{ "cargo_id": 6 }`
Sucesso 200: Membro
Erro 409: o usuário antigo já está com outra pessoa

PATCH /api/membros/{id}/exercito (`membros:editar_grupo`)
Envia: `{ "exercito": "targaryen" | "mantos_dourados" | "mantos_brancos" | "nobres" | null }`
Sucesso 200: Membro
A correção fica registrada. A própria pessoa não troca o exército.

### Pedidos de acesso

GET /api/acesso/pedidos?status=pendente (`pedidos:ver`)
`status`: `pendente`, `aprovado` ou `recusado`
Sucesso 200: `{ "itens": [ { "id": 4, "nome_rp": "...", "discord": "...", "exercito": "targaryen", "status": "pendente", "jurado_em": "...", "analisado_em": null, "motivo_recusa": null, "membro_id": null } ] }`
Pendentes vêm do mais antigo para o mais novo.

POST /api/acesso/pedidos/{id}/liberar (`pedidos:liberar`)
Envia: `{ "cargo_id": 6 }` (`cargo_id` pode faltar: aí entra o cargo inicial daquele grupo; o dos nobres se chama "Nobre")
Sucesso 200: Membro. O nome público é o nome no RP; o usuário de login nasce desse nome; a senha é a do pedido; o membro fica no exército escolhido
Erro 409: pedido já analisado, ou o nome já é de um membro

POST /api/acesso/pedidos/{id}/recusar (`pedidos:recusar`)
Envia: `{ "motivo": "..." }` (motivo opcional)
Sucesso 200: o pedido recusado
Erro 409: pedido já analisado

### Cargos

GET /api/cargos (exige login)
Sucesso 200: `{ "itens": [Cargo] }`, por `ordem`

POST /api/cargos (`cargos:criar`)

POST /api/cargos/{id}/duplicar (`cargos:criar`)
Sucesso 201: Cargo, com as permissões da origem que quem duplica também tem
Envia: `{ "nome": "Escudeiro" }`
Regras: nome de 2 a 40 letras, único. Entra no fim da hierarquia, só com `ponto:bater`
Sucesso 201: Cargo

PUT /api/cargos/ordem (`cargos:ordenar`)
Envia: `{ "ids": [1, 5, 3] }`, com todos os cargos na ordem nova
Sucesso 204
Erro 403: mover o próprio cargo ou um acima dele. O primeiro nunca sai do lugar
Erro 409: a lista não bate com os cargos que existem

PUT /api/cargos/{id}/membros/ordem (`cargos:ordenar`)
Envia: `{ "ids": [7, 3] }`, com todos os membros do cargo na ordem nova
Sucesso 204. Quem entra no cargo depois vai para o fim; quem muda de cargo perde o lugar que tinha
Erro 403: um cargo acima do seu
Erro 404: o cargo não existe
Erro 409: a lista não bate com os membros do cargo

DELETE /api/cargos/{id} (`cargos:apagar`)
Sucesso 204. As posições dos outros são refeitas
Erro 403: o próprio cargo ou um acima dele
Erro 409: ainda há membros no cargo

PATCH /api/cargos/{id} (`cargos:editar` para o nome, `cargos:permissoes` para os escopos)
Envia: `{ "nome": "Lanceiro", "escopos": ["ponto:bater", "ponto:ver_todos"] }`, os dois ou só um deles
Sucesso 200: Cargo
Erro 422: `campos` com `nome` (inclusive quando já existe)
Erro 409: o primeiro cargo não pode perder `cargos:permissoes`
Erro 403: tentar dar uma permissão que o próprio cargo não tem

### Montar formulários

GET /api/formularios?todos=1 (qualquer um de `formularios:criar`, `editar`, `publicar` ou `apagar`)
Sucesso 200: `{ "itens": [Formulário] }`, incluindo os fechados

POST /api/formularios (`formularios:criar`)

POST /api/formularios/{id}/duplicar (`formularios:criar`)
Sucesso 201: Formulário fechado, com as mesmas perguntas
Envia: `{ "titulo": "...", "descricao": "...", "botao": "Enviar", "icone": "pena", "ativo": true, "campos": [ { "id": null, "tipo": "escolha", "rotulo": "...", "ajuda": "", "obrigatorio": true, "opcoes": ["...", "..."] } ] }`
Regras: título de 3 a 80 letras; descrição até 160; de 1 a 30 perguntas; cada pergunta com texto de até 120 letras; pergunta de escolha com pelo menos duas opções diferentes
Sucesso 201: Formulário. O servidor cria o `id` do formulário a partir do título e o `id` de cada pergunta nova
Erro 422: `campos` com as chaves `titulo`, `descricao`, `campos` (lista vazia ou grande demais), `campos.{posição}.rotulo` e `campos.{posição}.opcoes` (a posição começa em 0)

PATCH /api/formularios/{id} (`formularios:editar`)

PATCH /api/formularios/{id}/situacao (`formularios:publicar`)
Envia: `{ "ativo": false }`
Sucesso 200: Formulário
Envia: o mesmo corpo do POST, inteiro. Pergunta que já existia manda o `id` dela; pergunta nova manda `id: null`
Sucesso 200: Formulário

DELETE /api/formularios/{id} (`formularios:apagar`)
Sucesso 204. As respostas já recebidas ficam guardadas.

### Formulários recebidos

GET /api/respostas?status=pendente&formulario_id= (`formularios:avaliar`)
`status`: `pendente`, `aprovada` ou `recusada`
Sucesso 200, as 200 mais recentes: `{ "itens": [ { "id": 12, "formulario_id": "exercito", "formulario_titulo": "Alistamento no exército", "enviada_em": "...", "status": "pendente", "campos": [ { "rotulo": "Nome do personagem", "valor": "..." } ] } ] }`

PATCH /api/respostas/{id} (`formularios:avaliar`)
Envia: `{ "status": "aprovada" }`
Sucesso 200: a resposta atualizada

GET /api/respostas/exportar?status=&formulario_id= (`formularios:exportar`)
Sucesso 200: o mesmo formato da lista, até 1000 respostas

### Notícias

POST /api/noticias (`noticias:criar`)
Envia: `{ "titulo": "...", "resumo": "...", "corpo": "..." }`
Regras: título de 3 a 120 letras; resumo de 3 a 240; corpo até 20000. O autor é quem está logado
Sucesso 201: Notícia

PATCH /api/noticias/{id} (`noticias:editar`)
Envia os mesmos três campos. Sucesso 200: Notícia

DELETE /api/noticias/{id} (`noticias:apagar`)
Sucesso 204

### Estratégias

O plano de batalha em cima do mapa (`site/img/campo-batalha.jpg`), com animação de um momento para o outro.

Quem vê: o autor; quem está no público escolhido; e, fora os rascunhos, quem tem `estrategias:criar` e um cargo acima do cargo do autor (o cargo 1 vê e corrige todas) ou quem tem `estrategias:moderar`. Quem corrige e apaga: o autor com `estrategias:criar`, esse cargo acima, ou quem tem `estrategias:moderar`. Para os outros, a estratégia responde 404, como se não existisse.

`publico`: `["todos"]` (todos os membros da casa), qualquer mistura de `"targaryen"`, `"mantos_dourados"`, `"mantos_brancos"` e `"nobres"`, ou `[]` (rascunho, só o autor vê). Nunca aparece na parte aberta do site.

GET /api/estrategias (qualquer membro)
Sucesso 200, as 200 mais recentes: `{ "itens": [ { "id": 7, "nome": "Defesa do vau", "descricao": "...", "publico": ["todos"], "autor": "Vaelor", "criada_em": "...", "atualizada_em": "...", "pode_editar": false } ] }`

GET /api/estrategias/{id} (qualquer membro que pode ver)
Sucesso 200: Estratégia = os campos da lista e mais `versao` e `plano`
Erro 404: não existe, ou não é para este membro

POST /api/estrategias (`estrategias:criar`)
Envia: `{ "nome": "...", "descricao": "...", "publico": ["mantos_brancos"], "plano": Plano }`
Regras: nome de 3 a 80 letras; descrição até 500. O autor é quem está logado
Sucesso 201: Estratégia

PATCH /api/estrategias/{id} (`estrategias:criar` ou `estrategias:moderar`)
Envia os mesmos campos e `versao`, a que veio na leitura. Autor e data de criação não mudam
Sucesso 200: Estratégia, com a versão nova
Erro 403: a estratégia é de alguém com cargo igual ou acima
Erro 409: outra pessoa salvou antes (`versao` antiga), ou quem não é o autor tentou virar rascunho

DELETE /api/estrategias/{id} (`estrategias:criar` ou `estrategias:moderar`)
Sucesso 204

### Auditoria

GET /api/painel/auditoria (`auditoria:ver`)
Sucesso 200, as 200 mais recentes: `{ "itens": [ { "id": 1, "quando": "...", "ator_nome": "Rhaegon", "acao": "membro.cargo", "alvo": "Daemon", "detalhe": "Soldado → Cavaleiro" } ] }`

```json
Plano:   { "campo": { "luz": "dia", "grade": false, "nomes": true, "homens": true, "trajetos": true }, "pecas": [Peça], "momentos": [Momento] }
Peça:    { "id": "a1", "grupo": "inimigos", "casa": "lannister", "nome": "", "tropa": "cavalaria", "homens": 250, "tamanho": "m", "cor": null }
Momento: { "id": "m2", "titulo": "...", "narracao": "...", "duracao": 4, "pausa": 1, "posicoes": { "a1": Posição }, "desenhos": [Desenho] }
Posição: { "x": 940, "y": 330, "giro": null, "formacao": "cunha", "situacao": "normal", "caminho": [[800, 160]], "espera": 0 }
Desenho: { "id": "d1", "tipo": "seta", "pontos": [[720, 580], [900, 400]], "cor": "vermelho", "espessura": "media", "tracejado": false, "texto": "", "simbolo": null, "fica": false }
```

- O campo mede 1600 x 900, em números inteiros, com a origem no canto de cima à esquerda.
- Um momento guarda só as peças que mudaram nele; as outras continuam como no momento anterior. O primeiro é a posição inicial.
- `duracao` e `espera` são segundos: quanto a peça leva para chegar e quanto espera antes de sair. `pausa` é o tempo parado no fim do momento.
- `giro` em graus (0 é para cima); `null` faz a peça virar sozinha para onde anda. `caminho` são os pontos por onde ela passa.
- `fica`: o desenho continua nos momentos seguintes.
- Limites: 60 peças, 20 momentos, 30 desenhos por momento e 24 pontos por caminho ou desenho.
- As listas de `grupo`, `tropa`, `formacao`, `situacao`, `simbolo`, `cor` e `luz` ficam em `app/estrategias/esquemas.py`, com os nomes da tela em `site/js/conteudo.js`. As casas inimigas são as do rodapé.
