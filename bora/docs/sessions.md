# Sessoes e protecao de acesso

## Fluxo de acesso por e-mail

1. `POST /auth/register` recebe `name` e `email`; `POST /auth/request-access` recebe `email` para quem ja tem cadastro.
2. Se aplicavel, a API envia um token por e-mail. Tokens de acesso duram 10 minutos, sao de uso unico e apenas o hash e salvo no banco. A resposta nao revela se o e-mail existe.
3. `POST /auth/confirm` recebe `{ "token": "..." }`. Token invalido, expirado ou reutilizado retorna `401`; sucesso cria sessao e envia o cookie `session`.
4. A sessao dura 7 dias. O cookie usa `HttpOnly`, `SameSite=Lax` e, com `NODE_ENV=production`, `Secure`.

## Consultar sessao atual

`GET /auth/session` — requer cookie de sessao. Retorna os dados publicos do usuario e `session.id`/`session.expiresAt`. O token da sessao nunca e retornado. Sem sessao ativa ou com sessao expirada/revogada retorna `401`.

## Encerrar sessao atual

`POST /auth/logout` — revoga apenas a sessao usada na requisicao e limpa o cookie.

## Encerrar todas as sessoes da propria conta

`POST /auth/logout-all` — revoga todas as sessoes ativas do usuario autenticado e limpa o cookie atual.

## Administrar sessoes

Todas as rotas seguintes exigem sessao autenticada de `ADMIN`.

- `GET /admin/users/:userId/sessions` lista datas e estado (`ACTIVE`, `EXPIRED`, `REVOKED`) das sessoes daquele usuario. Hashes e tokens nao aparecem na resposta.
- `DELETE /admin/sessions/:sessionId` revoga uma sessao ativa.

Sem sessao retorna `401`; usuario autenticado sem perfil `ADMIN` retorna `403`. IDs invalidos retornam `400`; usuario ou sessao inexistente/inativa retorna `404`.

## Limite de solicitacoes de acesso

`POST /auth/register` e `POST /auth/request-access` compartilham limite de 5 solicitacoes por IP a cada 15 minutos. Ao exceder, retornam `429`. Entradas expiradas sao removidas e o mapa tem limite de 10.000 IPs para evitar crescimento sem fim.

O limitador fica na memoria do processo: reiniciar o servidor limpa os contadores e multiplas instancias nao compartilham o estado. Para producao com varias instancias, trocar por armazenamento compartilhado (por exemplo Redis) ou limitar tambem no proxy.
