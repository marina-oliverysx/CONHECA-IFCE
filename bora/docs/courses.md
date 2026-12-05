# Catalogo de cursos

## Regras

- `name`, `type`, `modality` e `duration` sao obrigatorios.
- `name` deve ser texto nao vazio, com ate 120 caracteres.
- `type` e `modality` devem ser textos nao vazios, com ate 80 caracteres. A API nao limita os valores a uma lista fixa porque o projeto ainda nao definiu valores oficiais.
- `duration` deve ser um numero inteiro positivo seguro e representa a duracao total em horas.
- Espacos no inicio e no fim dos textos sao removidos. Campos desconhecidos sao recusados.
- Listas e detalhes dos cursos sao publicos. Criar, editar e remover exige sessao autenticada de `ADMIN`.

## Listar cursos

`GET /courses`

Retorna `{ "courses": [...] }`, em ordem alfabetica pelo nome.

## Consultar curso

`GET /courses/:id`

Exemplo: `GET /courses/1`. ID invalido retorna `400`; curso inexistente retorna `404`.

## Cadastrar curso

`POST /admin/courses` — requer cookie de sessao de `ADMIN`.

```json
{
  "name": "Informatica",
  "type": "Tecnico",
  "modality": "Presencial",
  "duration": 1200
}
```

Retorna `201` com o curso cadastrado. Dados invalidos retornam `400`; sessao ausente retorna `401`; perfil sem permissao retorna `403`.

## Editar curso

`PATCH /admin/courses/:id` — requer cookie de sessao de `ADMIN`. Envie um ou mais campos; os demais permanecem iguais.

```json
{
  "modality": "EAD",
  "duration": 900
}
```

Valem os mesmos limites do cadastro. ID invalido retorna `400`; curso inexistente retorna `404`; sucesso retorna `200` com o curso atualizado. Corpo vazio e campos desconhecidos retornam `400`.

## Remover curso

`DELETE /admin/courses/:id` — requer cookie de sessao de `ADMIN`. Retorna `204` quando removido, `400` para ID invalido e `404` quando o curso nao existe. Sessao ausente retorna `401`; perfil sem permissao retorna `403`.

## Organizacao do codigo

- `src/routes/courseRoutes.ts` registra as rotas publicas.
- `src/routes/adminCourseRoutes.ts` protege cadastro, edicao e remocao com `requireAuth` e `requireRole("ADMIN")`.
- `src/controllers/courseController.ts` valida os dados e executa as consultas Prisma.
- `src/app.ts` monta os routers em `/courses` e `/admin/courses`.
