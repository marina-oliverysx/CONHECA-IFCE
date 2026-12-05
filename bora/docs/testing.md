# Testes automatizados

Os testes usam o runner nativo do Node.js e fazem requisições HTTP reais ao Express, com PostgreSQL e armazenamento local isolados. O fluxo de e-mail é substituído por uma caixa de saída em memória somente quando `NODE_ENV=test`; nenhum teste envia e-mail real.

## Preparar o banco separado

1. Crie um banco PostgreSQL separado chamado `conheca-ifce-test`. Não use o banco de desenvolvimento nem o de produção.
2. Copie `.env.test.example` para `.env.test` e preencha `DATABASE_URL_TEST` com a conexão desse banco. O arquivo `.env.test` está no `.gitignore`.
3. Confirme que o nome do banco termina em `-test` ou `_test`. `npm test` recusa URLs sem esse sufixo e também recusa usar o mesmo banco de `DATABASE_URL`.

Com o PostgreSQL do `docker-compose.yml` ativo, uma forma de criar o banco local é:

```powershell
docker exec conheca-ifce-postgres psql -U postgres -d postgres -c 'CREATE DATABASE "conheca-ifce-test";'
```

Se o banco já existir, não precisa criá-lo novamente. O comando de testes aplica nele as migrações versionadas com `prisma migrate deploy`; não executa seed nem reset.

## Executar

```powershell
npm run typecheck
npm test
```

Ou execute os dois comandos juntos:

```powershell
npm run check
```

Os cenários cobrem cadastro e token de acesso, token vencido/reutilizado, sessão vencida/revogada, permissões dos três perfis, ciclo de publicação, upload de imagem válida/inválida/acima de 5 MiB, chat e moderação, busca/filtros/paginação e exclusão de rascunhos dos resultados.

Cada execução usa e-mails `example.invalid` exclusivos e remove os usuários, sessões, tokens, mensagens, publicações, cursos, páginas, imagens e arquivos que criou, mesmo se uma asserção falhar.

## Automação

`.github/workflows/ci.yml` executa `npm run check` em cada push e pull request, usando um PostgreSQL descartável do próprio job de CI.

The local backup rehearsal is documented in `docs/production-setup.md` and can be run with `powershell -ExecutionPolicy Bypass -File scripts/test-backup-restore.ps1`. It is restricted to a local database ending in `-test` or `_test`; it refuses an existing restore target and compares restored migration history and public table catalog before cleanup.
