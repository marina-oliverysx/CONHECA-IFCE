# Galeria de imagens

## Formatos, tamanho e categorias

- Upload multipart/form-data usando o campo `image`.
- Formatos permitidos: JPEG, PNG e WebP. O servidor valida o tipo informado e a assinatura binaria do arquivo.
- Tamanho maximo: 5 MiB por imagem.
- Legenda (`caption`): texto obrigatorio de 1 a 200 caracteres.
- Categoria obrigatoria: `CAMPUS`, `EVENT`, `COURSE`, `STUDENT` ou `OTHER`.
- Os arquivos ficam em `uploads/gallery` com nome gerado pelo servidor. A API devolve o caminho publico em `file`.
- Listagem e consulta sao publicas. Cadastro, edicao e remocao exigem sessao `ADMIN`.

## Listar imagens

`GET /gallery` lista todas. Use `GET /gallery?category=COURSE` para filtrar por categoria.

## Consultar imagem

`GET /gallery/:id`, por exemplo `GET /gallery/1`. ID invalido retorna `400`; imagem inexistente retorna `404`.

## Cadastrar imagem

`POST /admin/gallery` — requer sessao `ADMIN`, `multipart/form-data` com campos `image`, `caption` e `category`.

Exemplo de campos: imagem `campus.webp`, legenda `Entrada principal`, categoria `CAMPUS`.

Retorna `201`. Arquivo ausente ou campos/formato invalidos retornam `400`; acima de 5 MiB retorna `413`; sessao ausente retorna `401`; perfil sem permissao retorna `403`.

## Editar imagem

`PATCH /admin/gallery/:id` — requer sessao `ADMIN`. Envie um ou mais campos `image`, `caption`, `category`; os demais ficam iguais. Se trocar o arquivo, o arquivo anterior e removido depois da atualizacao.

## Remover imagem

`DELETE /admin/gallery/:id` — requer sessao `ADMIN`. Retorna `204`; ID invalido retorna `400`; imagem inexistente retorna `404`. Se uma publicacao ainda usar a imagem, a API retorna `409`.

## Arquitetura

- `src/routes/galleryRoutes.ts` define leitura publica.
- `src/routes/adminGalleryRoutes.ts` protege escrita com `requireAuth` e `requireRole("ADMIN")`.
- `src/middleware/galleryUpload.ts` limita tamanho e formatos de upload.
- `src/controllers/galleryController.ts` valida categorias e campos, grava arquivos e usa Prisma.
- `src/app.ts` publica arquivos por `/uploads` e monta os routers em `/gallery` e `/admin/gallery`.
