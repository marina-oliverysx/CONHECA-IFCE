# Configuracao de producao

## Desenvolvimento local

Copie `.env.example` para `.env` e preencha `DATABASE_URL` e as credenciais de email quando for testar login por email. Use `STORAGE_PROVIDER=local`; os arquivos ficam em `uploads/gallery`, que e ignorada pelo Git. O backend libera por padrao origens locais nas portas 5173 e 3000.

Inicie com `npm run dev`. O servidor valida as variaveis necessarias antes de abrir a porta. Nao envie `.env` para Git nem compartilhe chaves.

## Producao

Use `.env.production.example` como lista de nomes, mas configure os valores no painel seguro do provedor de hospedagem. Nao crie commit com credenciais reais. A aplicacao exige `NODE_ENV=production`, PostgreSQL, SendGrid, `STORAGE_PROVIDER=s3`, bucket/credenciais S3, URL publica HTTPS para arquivos, URL HTTPS da API e origens HTTPS do frontend.

Configure um bucket S3 (ou compativel) com acesso publico de leitura controlado para os objetos da galeria e permissao de escrita/exclusao apenas para as credenciais do backend. Configure a regra CORS do bucket/CDN para as origens do frontend. `S3_PUBLIC_BASE_URL` deve apontar para o endereco publico que entrega os objetos.

Cadastre o dominio da API e o dominio do frontend no provedor DNS/hospedagem e habilite TLS/HTTPS no proxy ou plataforma. Use os dominios reais em `PUBLIC_BASE_URL`, `CORS_ORIGINS` e `S3_PUBLIC_BASE_URL`; o repositorio nao pode provisionar DNS nem emitir certificados sem acesso a esses provedores. O backend confia em um proxy reverso em producao e envia cookies `Secure`, `HttpOnly` e `SameSite=Lax`.

## Variaveis verificadas na inicializacao

- `NODE_ENV`: `development`, `test` ou `production`.
- `DATABASE_URL`: endereco PostgreSQL.
- `PORT`: inteiro de 1 a 65535; padrao 3000.
- `STORAGE_PROVIDER`: `local` no desenvolvimento; `s3` obrigatorio em producao.
- `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BASE_URL`: obrigatorias com S3.
- `S3_ENDPOINT`: opcional para servicos compativeis; se usado em producao, HTTPS.
- `PUBLIC_BASE_URL`, `CORS_ORIGINS`, `SENDGRID_API_KEY`, `ADMIN_EMAIL`, `AUTH_EMAIL_FROM`, `AUTH_EMAIL_REPLY_TO`: obrigatorias em producao; URLs/origens precisam de HTTPS e enderecos precisam ser emails validos.

Se faltar uma variavel ou ela for invalida, o servidor mostra o nome do campo, encerra a inicializacao e nao imprime seu valor secreto.

## Migrações seguras no Neon/Render

A aplicacao usa `DATABASE_URL` em runtime. No Neon, configure essa variavel com a URL pooled para as requisicoes da API e `DIRECT_URL` com a URL direta para comandos Prisma. `prisma7.config.ts` usa `DIRECT_URL` em `NODE_ENV=production`; localmente aceita `DIRECT_URL` ou volta para `DATABASE_URL`.

Antes da primeira implantacao, crie um backup/checkpoint do banco e confira as migracoes pendentes com `npx prisma migrate status`. Para aplicar apenas as migracoes versionadas que ainda nao foram aplicadas, rode `npm run db:deploy` (`prisma migrate deploy`) usando `DIRECT_URL`. Esse comando nao reinicializa nem apaga o banco; nao use `migrate reset`, `db push` ou comandos de reset em producao. Revise cada novo arquivo SQL da migracao antes de implantar: uma migracao escrita com `DROP`, `TRUNCATE` ou alteracao destrutiva ainda pode remover dados. No Render, use o comando de pre-deploy quando disponivel; caso contrario, execute a migracao uma vez em etapa controlada antes de liberar a versao. Nao coloque migracao no comando de inicializacao de cada instancia.

## Health check

`GET /health` executa `SELECT 1` no banco. Retorna `200` com `{ "status": "ok", "api": "ok", "database": "ok" }` quando API e banco respondem, ou `503` sem detalhes internos quando o banco nao responde. Configure o health check do Render para `/health`.

## Verificacao de imagens em producao

Depois de preencher credenciais de S3 e publicar, use uma imagem temporaria e uma conta ADMIN de teste para: fazer upload, confirmar URL publica e leitura, conferir que HEAD/validacao do arquivo passa e excluir pela API. Confirme no bucket que o objeto foi removido e apague tambem o registro temporario. Nao teste usando imagem real ligada a publicacao. Credenciais/bucket ainda precisam ser fornecidos e verificados no ambiente real; teste local com `STORAGE_PROVIDER=local` nao substitui esse teste.

## Shared access rate limit

Registration and email access requests use a PostgreSQL counter shared by every API instance: five requests per IP in a 15-minute window. IPs are stored only as HMAC keys. Set the same `RATE_LIMIT_SECRET` (at least 32 random characters) on every production instance. If the database is unavailable, these endpoints fail closed with `503`. Expired counters are pruned periodically. Trust only the known hosting proxy when determining `request.ip`.

## Backup restore rehearsal

The restore rehearsal is deliberately limited to the local Docker database and a database whose name ends in `-test` or `_test`. It refuses to overwrite an existing restore target. With Docker Desktop and `.env.test` configured, run:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/test-backup-restore.ps1
```

The script creates a custom-format `pg_dump` inside the PostgreSQL container, restores it into a new disposable `*-restore-test` database, compares migration history and the public table catalog, then removes only the temporary restore database and dump file. This checks the local backup/restore procedure; it does not prove that a hosted production backup is restorable. Before launch, repeat the rehearsal against a backup from the chosen host in a separate staging database.
