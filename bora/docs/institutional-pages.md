# Paginas institucionais

## Regras de dados

- `title`: texto obrigatorio, de 1 a 150 caracteres depois de remover espacos externos.
- `content`: texto obrigatorio, de 1 a 20000 caracteres depois de remover espacos externos.
- `slug`: identificador obrigatorio e unico, em letras minusculas sem acento, numeros e hifens. Deve comecar e terminar com letra ou numero. Exemplo: `sobre-o-campus`.
- A API nao gera o slug automaticamente. O cliente deve enviar o slug.
- Listar e consultar sao rotas publicas. Criar, editar e remover requer sessao e perfil `ADMIN`.

## Listar paginas

`GET /institutional-pages`

Retorna `{ "pages": [...] }`, em ordem alfabetica pelo titulo.

## Consultar pagina pelo slug

`GET /institutional-pages/:slug`

Exemplo: `GET /institutional-pages/sobre-o-campus`. Slug invalido retorna `400`; pagina inexistente retorna `404`.

## Cadastrar pagina

`POST /admin/institutional-pages` — requer sessao de `ADMIN`.

```json
{
  "title": "Sobre o campus",
  "content": "Informacoes institucionais do campus.",
  "slug": "sobre-o-campus"
}
```

Retorna `201`. Campo invalido retorna `400`; slug existente retorna `409`; sessao ausente retorna `401`; perfil sem permissao retorna `403`.

## Editar pagina

`PATCH /admin/institutional-pages/:id` — requer sessao de `ADMIN`. Envie um ou mais campos permitidos; os outros permanecem iguais.

```json
{
  "title": "Conheca o campus"
}
```

Retorna `200`; corpo vazio ou invalido retorna `400`; pagina inexistente retorna `404`; slug ja utilizado retorna `409`.

## Remover pagina

`DELETE /admin/institutional-pages/:id` — requer sessao de `ADMIN`. Retorna `204` quando removida, `400` para ID invalido e `404` quando nao existe.

## Organizacao do codigo

- `src/routes/institutionalPageRoutes.ts` registra as rotas publicas.
- `src/routes/adminInstitutionalPageRoutes.ts` protege as operacoes de escrita com `requireAuth` e `requireRole("ADMIN")`.
- `src/controllers/institutionalPageController.ts` valida os dados e executa as consultas Prisma.
- `src/app.ts` monta os routers em `/institutional-pages` e `/admin/institutional-pages`.
