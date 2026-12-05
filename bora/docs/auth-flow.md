# Email authentication and role access

The API has no password login. Public registration creates a `VISITOR`; the user requests a one-time token by email, confirms it, and receives an HTTP-only session cookie.

## SendGrid setup

This project uses the SendGrid Mail Send API. For development without a domain, verify one sender email with Single Sender Verification. This is for testing; domain authentication is recommended before production. Create a SendGrid API key limited to mail sending, then put it only in the local `.env` file:

```env
SENDGRID_API_KEY=your_private_sendgrid_key
AUTH_EMAIL_FROM=the-exact-verified-sender@example.com
AUTH_EMAIL_REPLY_TO=reply-address@example.com
```

Never commit or share `.env`. Restart the API after changing it.

## Auth endpoints

- `POST /auth/register` with `{"name":"Ana","email":"ana@example.com"}` creates a visitor if needed and requests a token. The response is generic (`202`) to avoid exposing account existence.
- `POST /auth/request-access` with `{"email":"ana@example.com"}` requests a token for an existing account. Response is also generic (`202`).
- `POST /auth/confirm` with `{"token":"TOKEN_FROM_EMAIL"}` accepts a valid, unused token for 10 minutes and sets a seven-day `session` cookie.
- `GET /auth/me` returns the authenticated user's public fields and role.
- `POST /auth/logout` revokes the current session and clears the cookie.

## Role policy

| Route | Permission |
|---|---|
| `/auth/register`, `/auth/request-access`, `/auth/confirm` | Public |
| `/auth/me`, `/auth/logout`, `/task` | Any authenticated role |
| `/visitor/area` | `VISITOR` only |
| `/member/area` | `MEMBER` or `ADMIN` |
| `/admin/area`, `PATCH /admin/users/:id/role` | `ADMIN` only |

The visitor/member/admin area routes are demonstration placeholders. Replace them with actual project features as those features are built. Promotion accepts only `{"role":"MEMBER"}` and only changes a current `VISITOR` when called by an authenticated administrator.

The request endpoints share a PostgreSQL limit of five requests per IP per 15 minutes, including malformed JSON bodies. The IP is stored only as an HMAC key. `RATE_LIMIT_SECRET` must be at least 32 characters and identical across production instances. The counter is shared across instances; see `docs/production-setup.md` for configuration.

## Manual checks

1. Start PostgreSQL and run `npm run dev`.
2. Register a test visitor and confirm its role in Prisma Studio.
3. Confirm the email arrives, submit its token to `/auth/confirm`, and keep the cookie in the API client.
4. Check `/auth/me` and `/task`; log out and confirm `/auth/me` returns `401`.
5. Try each area using visitor, member, and admin sessions. The allowed/denied responses should match the role table.
6. Promote a visitor with an admin session; try the same request with a visitor session and confirm it is denied.

The API returns neither raw tokens nor their hashes. Token and session values are hashed in PostgreSQL. In production, use HTTPS, enable `NODE_ENV=production` so cookies receive `Secure`, and review CSRF protections for the frontend's deployment origin.
