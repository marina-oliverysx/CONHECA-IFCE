# Backups, retention, and safe incident checks

## Backup plan with no additional hosting service

The project creates an encrypted PostgreSQL custom-format backup with `npm run db:backup`. The default destination is `%USERPROFILE%\BoraQueBoraBackups`, outside the project. Files use AES-256-GCM and only backups older than 30 days are removed. The backup contains database data, including user emails and chat/contact records; never commit or share it. Store `BACKUP_ENCRYPTION_KEY` outside Git and keep a separate safe copy of that key. Without the key, a backup cannot be restored.

On the Windows computer used for backups, set `BACKUP_DATABASE_URL` to the Neon direct connection URL and `BACKUP_ENCRYPTION_KEY` to 64 random hexadecimal characters in the ignored `.env` file. Both settings are required; the scripts never guess between development and production databases. Install PostgreSQL client tools (`pg_dump` and `pg_restore`) and make sure `pg_dump` is on `PATH`. `pg_dump` reads connection details from process environment; the script does not print the URL or database password.

To create a key, run this once in PowerShell and put the result in the ignored `.env` file. Do not paste the result into chat, Trello, screenshots, or source control:

```powershell
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

The free Neon plan currently provides automatic point-in-time restore for up to 6 hours, capped at 1 GB of change history. This is a short recovery window, not a long-term downloadable backup. Render Free Postgres does not provide backups and expires after 30 days, so this project should use Neon for the database if the goal is to avoid a paid Render database plan. See [Neon history window](https://neon.com/docs/postgres/backup-restore/history-window), [Neon restore](https://neon.com/docs/postgres/backup-restore/branch-restore), and [Render free-plan limits](https://render.com/docs/free).

The extra encrypted dump is stored on the Windows computer, so the scheduled copy does not add a hosting charge. Register a daily 3:00 AM task with:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/register-daily-maintenance-task.ps1
```

The task runs only while this Windows account is signed in; if the computer was asleep or off, Windows starts the task when it becomes available. The local disk is not an off-site copy. Keep the computer's disk protected and, if available, copy encrypted backup files to a separate drive you control. No remote backup service is configured by this project.

The database dump does not contain image bytes held by the configured S3-compatible object store. Gallery images are retained until an `ADMIN` deletes them; the deletion route removes the stored object. Protect the object-storage account separately and do not assume a PostgreSQL backup can restore those files.

## Restore an encrypted backup

Create a new empty recovery database first. Never point a restore at the active production database. Configure `BACKUP_RESTORE_DATABASE_URL` in the local process environment or ignored `.env`, then run:

```powershell
npm run db:restore -- "<path to the .dump.enc backup>"
```

Put `BACKUP_RESTORE_DATABASE_URL` for a new empty recovery database in the ignored `.env` file before running the command. The restore command checks that the target has no public tables and differs from the source, authenticates and decrypts the archive, validates its PostgreSQL format, then restores without a clean/drop operation. If an interrupted restore leaves partial objects, discard that separate recovery database and create a new empty one before retrying. Verify the recovered site before changing the production connection URL.

## Data retention policy

The daily `npm run db:maintenance` job takes the encrypted backup first, then applies these rules:

| Data | Retention | Cleanup behavior |
|---|---:|---|
| Email login tokens | 24 hours after use or expiry | Delete old token hashes; raw tokens are never stored. |
| Sessions | 30 days after expiry or revocation | Delete old session hashes after the audit window. |
| Access rate-limit counters | 24 hours after the limit window expires | Delete old HMAC keys and counters. |
| Active chat messages | 365 days | Delete older messages. |
| Removed chat messages | 30 days after removal | Delete the removal marker and its author reference. |
| Contact-form messages | 180 days | Delete old contact records, including the submitted email and message. |
| Gallery images | Until an `ADMIN` deletes them | No age-based cleanup; preserve images that may be reused. The deletion route removes the object. |

Before enabling the daily task, run `npm run db:retention` to review counts. That command is a dry run. `npm run db:retention -- --apply` permanently deletes the records shown by the policy. `npm run db:maintenance` does the backup first and then performs the cleanup.

## Investigate a failure without exposing private data

1. Note the approximate time in UTC, route, HTTP status, and a short description of what the user saw. Do not include request bodies, email addresses, cookies, access tokens, database URLs, API keys, or chat text in the report.
2. Check the hosting service's deployment events and sanitized application logs. Application error logs contain only fixed event labels; do not add raw `error`, request, header, or environment values to logs.
3. Check `GET /health` for API/database availability. It reports status only and does not return connection details.
4. Check that required environment-variable *names* are configured in Render/Neon, but do not copy their values into tickets or chat. Restart only the API after confirming the secret settings; do not paste a connection URL into a terminal command that will be saved in shell history.
5. Reproduce with `npm run check` against the isolated `*-test` database. Use `npm run db:retention` without `--apply` to inspect cleanup counts.
6. For data recovery, restore to a new empty database first and verify it before changing any production URL. Do not use `pg_restore --clean`, `migrate reset`, or a restore command against the live database.
7. Record the time, route, status, event label, recovery action, and result. Keep the incident note free of user data and secrets.
