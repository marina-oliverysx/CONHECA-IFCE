# Frontend Conheça IFCE

Interface estática, sem dependências e conectada à API Express deste projeto.

## Executar localmente

1. No terminal do backend, inicie o PostgreSQL e execute `npm run dev`.
2. Abra outro PowerShell na pasta do projeto e execute:

   ```powershell
   node frontend/serve.mjs
   ```

3. Abra `http://localhost:5173` no navegador. O endereço padrão da API é `http://localhost:3000`.
4. Se a API estiver em outro endereço, abra **Conexão da API** no rodapé, informe a URL base e salve.

O servidor HTTP serve apenas os arquivos estáticos; não há custo de serviço externo ou pacote adicional do frontend. Para produção, publique a pasta `frontend` em um host HTTPS e configure `CORS_ORIGINS` no backend com a origem exata do site. Defina a URL HTTPS da API na conexão da interface. A sessão usa o cookie `HttpOnly` emitido pela API e as requisições incluem credenciais.

## O que a interface conecta

- Cadastro e pedido de acesso por e-mail; confirmação do token de uso único e sessão.
- Conteúdo público: notícias, eventos, cursos, páginas, imagens e busca com paginação.
- Painel `ADMIN`: criar/editar/remover cursos e páginas; criar/editar/publicar/despublicar/remover notícias e eventos; enviar imagens e atualizar legenda/remover imagem.
- Chat autenticado, envio de mensagens e remoção pelo autor ou por `ADMIN`.

As permissões continuam sendo aplicadas pelo backend. Esconder ou mostrar o painel na interface não substitui a autorização da API.
