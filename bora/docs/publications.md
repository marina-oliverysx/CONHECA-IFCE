# Publicações: regras e rotas

## Regras adotadas

- `title`, `summary`, `category` e `status` são obrigatórios na criação.
- `title` aceita de 1 a 150 caracteres; `summary`, de 1 a 2000; `category`, de 1 a 80. Espaços nas pontas são removidos.
- `status` identifica o conteúdo: `NEWS` ou `EVENT`.
- Toda publicação criada começa como `type: DRAFT`, sem `timepublished`. O cliente não pode criar diretamente uma publicação pública.
- Rotas públicas só retornam `type: PUBLISHED`; rascunhos e IDs inexistentes retornam a mesma resposta `404` na consulta individual.
- Criar publicação exige sessão e perfil `ADMIN`.

## Listar conteúdo publicado

`GET /publications`

Filtros opcionais:

- `status=NEWS` ou `status=EVENT`
- `category=nome-da-categoria`

Exemplos:

```http
GET /publications
GET /publications?status=EVENT
GET /publications?category=Campus
```

A resposta contém `publications`, ordenadas da publicação mais recente para a mais antiga.

## Consultar publicação

`GET /publications/:id`

Exemplo: `GET /publications/12`. Apenas publicações publicadas são visíveis.

## Criar rascunho

`POST /admin/publications` — requer cookie de sessão de `ADMIN`.

```json
{
  "title": "Semana de Ciência",
  "summary": "Atividades abertas à comunidade do campus.",
  "category": "Campus",
  "status": "EVENT"
}
```

Retorna `201` com o registro criado como `DRAFT`. Campos ausentes/inválidos retornam `400`; sessão ausente retorna `401`; perfil sem permissão retorna `403`.

## Editar publicação

`PATCH /admin/publications/:id` — requer sessão de `ADMIN`. Envie um ou mais campos permitidos; campos omitidos permanecem iguais.

Campos editáveis: `title`, `summary`, `category`, `status`. `status` aceita somente `NEWS` ou `EVENT`. Não envie `type` nem `timepublished`; a visibilidade é controlada pela rota de publicação.

```json
{"title":"Semana de Ciência e Tecnologia","status":"EVENT"}
```

Retorna `200` com a publicação atualizada. ID inválido retorna `400`; publicação inexistente retorna `404`.

## Listar publicações para administração

`GET /admin/publications` — requer sessão de `ADMIN`. Retorna `{ "publications": [...] }` incluindo rascunhos e publicados, ordenados pela atualização mais recente. A rota é destinada ao painel de gestão; a listagem pública continua retornando somente publicações publicadas.

## Publicar ou despublicar

`PATCH /admin/publications/:id/publish` — requer sessão de `ADMIN`.

Publicar:

```json
{"published":true}
```

Despublicar:

```json
{"published":false}
```

Publicar define `type: PUBLISHED` e registra `timepublished` no servidor. Despublicar define `type: DRAFT` e limpa `timepublished`. O campo deve ser booleano e ser o único campo do corpo.

## Remover publicação

`DELETE /admin/publications/:id` — requer sessão de `ADMIN`. Retorna `204` quando remove; ID inválido retorna `400`; registro inexistente retorna `404`.

## Validações

Criação e edição aceitam somente os campos previstos. Título, resumo e categoria são textos não vazios após remover espaços nas pontas; os limites são 150, 2000 e 80 caracteres, respectivamente. A criação sempre começa como rascunho, mesmo que o cliente tente enviar `type` ou `timepublished` (esses campos extras são rejeitados).

## Organização do código

- `src/routes/publicationRoutes.ts` registra as rotas públicas de listagem e consulta.
- `src/routes/adminPublicationRoutes.ts` registra as rotas administrativas e aplica autenticação e autorização `ADMIN` antes dos handlers.
- `src/controllers/publicationController.ts` valida entradas, executa operações Prisma e monta as respostas HTTP.
- `src/app.ts` monta os routers nos prefixos `/publications` e `/admin/publications`.

## Imagem vinculada

A imagem e opcional. Em `POST /admin/publications` ou `PATCH /admin/publications/:id`, envie `imagemId` com o ID de uma imagem cadastrada pela galeria. A API confirma que o registro existe e que o arquivo local correspondente esta disponivel. Para desvincular durante a edicao, envie `{"imagemId":null}`.

Exemplo de rascunho com imagem:

```json
{
  "title": "Semana de Ciencia",
  "summary": "Atividades no campus.",
  "category": "Campus",
  "status": "EVENT",
  "imagemId": 3
}
```

As consultas publicas `GET /publications` e `GET /publications/:id` incluem `imagem` com `id`, `file`, `caption` e `category`. `file` e um caminho publico, por exemplo `/uploads/gallery/arquivo.webp`.

Antes de publicar, a API confere novamente titulo, resumo, categoria, tipo de conteudo e disponibilidade do arquivo da imagem vinculada, se houver. Se o arquivo tiver sido removido, a publicacao e recusada com `400` ate o vinculo ser corrigido. As rotas de criacao, edicao, publicacao e remocao continuam protegidas por `requireAuth` e `requireRole("ADMIN")`.
