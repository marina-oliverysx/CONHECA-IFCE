# Busca publica

## Rota

`GET /search?q=termo` pesquisa cursos, paginas institucionais, noticias e eventos publicados. Nao exige sessao.

## Parametros

- `q` obrigatorio: texto de 2 a 100 caracteres.
- `kind` opcional: `COURSE`, `PAGE`, `NEWS` ou `EVENT`.
- `category` opcional: filtra a categoria de noticias/eventos; so pode ser usado junto com `kind=NEWS` ou `kind=EVENT`. Aceita de 1 a 80 caracteres.
- `page` opcional: pagina de resultados, comeca em 1 e vai ate 10000. Padrao: `1`.
- `limit` opcional: itens por pagina entre 1 e 50. Padrao: `20`.

Filtros desconhecidos/incompativeis ou parametros fora dos limites retornam `400`.

## Exemplos

```http
GET /search?q=informatica
GET /search?q=campus&kind=PAGE
GET /search?q=tecnologia&kind=EVENT&category=Campus
GET /search?q=curso&page=2&limit=10
```

## Formato e ordenacao

```json
{
  "query": "campus",
  "page": 1,
  "limit": 20,
  "total": 1,
  "totalPages": 1,
  "results": [
    {
      "id": 4,
      "kind": "PAGE",
      "title": "Sobre o campus",
      "description": "Conteudo resumido...",
      "path": "/institutional-pages/sobre-o-campus",
      "category": null,
      "updatedAt": "2026-01-01T00:00:00.000Z",
      "image": null
    }
  ]
}
```

Todos os resultados usam `id`, `kind`, `title`, `description`, `path`, `category`, `updatedAt` e `image`. A ordem dos grupos e `COURSE`, `EVENT`, `NEWS`, `PAGE`; dentro de cada grupo, titulo alfabetico e ID crescente. Cursos e paginas sao conteudo publico. Noticias e eventos entram somente quando `type=PUBLISHED`, e incluem imagem vinculada quando existir.

## Codigo

- `src/routes/searchRoutes.ts` registra `GET /search` como rota publica.
- `src/controllers/searchController.ts` valida filtros, conta resultados e pagina os grupos na ordem documentada.
