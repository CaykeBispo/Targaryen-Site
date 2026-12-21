# Contrato da API

O combinado entre as páginas do site e o servidor. Código e contrato mudam juntos.

Todo erro vem no mesmo formato:

```json
{ "erro": { "codigo": "NAO_ENCONTRADO", "mensagem": "...", "campos": {} } }
```

## Checagem de saúde
GET /api/saude   (público)
Usado em: monitoramento, para saber se o servidor está de pé

Sucesso 200: { "status": "ok" }

## Páginas

A página inicial (`site/index.html`) é entregue em `/`. Endereço que não existe devolve 404.
Ainda não há operações que guardam dados.
