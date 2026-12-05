# Chat

## Regras e acesso

- Qualquer usuario autenticado (`VISITOR`, `MEMBER` ou `ADMIN`) pode listar e enviar mensagens.
- Mensagens devem conter `content` com texto nao vazio de ate 2000 caracteres. Espacos nas pontas sao removidos.
- A API define o autor a partir da sessao; o cliente nao pode escolher o `autorID`.
- A listagem devolve 50 mensagens mais recentes por padrao; `limit` aceita de 1 a 100.
- O autor pode remover a propria mensagem; `ADMIN` pode remover qualquer mensagem.
- A remocao e logica: preserva o registro com status `REMOVED`, apaga o texto original e exibe `[Mensagem removida]` na listagem.

## Moderacao administrativa

`ADMIN` usa o mesmo endpoint `DELETE /chat/messages/:id` para moderar qualquer mensagem ativa. A acao remove o texto original e deixa o marcador de mensagem removida no historico. Um `VISITOR` ou `MEMBER` que tente remover a mensagem de outra pessoa recebe `404`.

## Listar mensagens

`GET /chat/messages` — requer cookie de sessao. Exemplo: `GET /chat/messages?limit=30`.

Retorna `{ "messages": [...] }` em ordem da mais recente para a mais antiga. Sem sessao retorna `401`; limite invalido retorna `400`.

## Enviar mensagem

`POST /chat/messages` — requer cookie de sessao e JSON:

```json
{ "content": "Ola, pessoal!" }
```

Retorna `201` com a mensagem e dados publicos do autor. Conteudo ausente, vazio ou acima de 2000 caracteres retorna `400`; sem sessao retorna `401`.

## Remover mensagem

`DELETE /chat/messages/:id` — requer cookie de sessao. O autor remove a propria mensagem; `ADMIN` pode remover qualquer mensagem. Retorna `200` quando removida. ID invalido retorna `400`; mensagem inexistente, ja removida ou pertencente a outro usuario retorna `404`.

## Codigo

- `src/routes/chatRoutes.ts` exige sessao em todas as rotas do chat.
- `src/controllers/chatController.ts` valida mensagens e aplica as regras de autoria e remocao.
- `src/app.ts` monta as rotas em `/chat`.
