# Local development

Use Node.js 22 and MariaDB with the existing migration-compatible SQL engine.
Windows, macOS and Linux use the same commands; XAMPP is optional.

```bash
git clone <repository-url>
cd blitz-elements-main-codex
npm ci
```

Create a local database and a password-protected account scoped to that database
using your database administrator. Copy `.env.example` to root `.env`, then set
`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME` and `DB_PASSWORD`. Database names are
configuration, not application eligibility. The database must already exist.

Generate a fresh 32-byte base64 `MFA_ENCRYPTION_KEY` privately for a fresh database.
Never regenerate the encryption key when reopening an existing encrypted database.
Set `INTERNAL_ADMIN_EMAIL` and `PRODUCTS_ADMIN_EMAIL` to the two intended distinct
administrator contacts. No administrator password is hardcoded or collected by seed.

```bash
npm run db:migrate
npm run db:seed
npm run dev
```

Open the configured `APP_URL` (default `http://localhost:3001`). Startup validates
configuration and migration checksums; it never applies migrations or seeds.
The server binds to loopback in development and owns its supervised mail worker.
Ctrl+C stops both. Windows retains Job Object containment; other platforms use
foreground process ownership and worker IPC disconnection shutdown. No command
stops unrelated processes or controls the database service.

## Configuration

Root `.env` is private and Git-ignored. It is the sole ordinary development file.
There is no owner.json fallback, database-name allowlist, XAMPP path eligibility,
ordinary recipient approval file or mandatory environment-file selector.

Precedence is explicit injected process environment over root `.env`. Loading is
once per process; restart after editing configuration. `APP_ENV=production` in the
process environment skips root `.env` and uses injected settings only. Existing
VPS service injection remains supported. `DB_DATABASE` and `DATABASE_URL` are
legacy production aliases; conflicting aliases fail closed. Never commit `.env`.

The optional passwordless exception requires `DB_ALLOW_EMPTY_PASSWORD=1`, development
mode, a loopback application origin and loopback DB host. It is unavailable to
production and automated test configurations. Prefer password-protected scoped users.

Server configuration is not loaded through Vite. Vite environment-file loading and
automatic public prefixes are disabled; unsupported `VITE_*` / `PUBLIC_*` fields are
rejected by runtime loading. `PUBLIC_SITE_URL` is the only approved public-prefix
field; no server environment object is exposed through an endpoint. Build packaging
scans client/server artifacts for private dotenv files and configured secret values.

## Database commands

| Command                | Behavior                                                                                                                                  |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run db:check`     | Validate configured connection and selected database identity                                                                             |
| `npm run db:status`    | Show pending/applied/partial/checksum mismatch states                                                                                     |
| `npm run db:migrate`   | Apply pending SQL in order under a connection lock; verify existing checksums; refuse partial history                                     |
| `npm run db:seed`      | Verify migrated catalogue/permissions; idempotently invite both administrators and create development-only plans when checkout is enabled |
| `npm run mail:process` | Process a bounded queue batch with the same configuration                                                                                 |
| `npm run build`        | Build and package the Node application; scan output for secrets                                                                           |
| `npm start`            | Validate configuration and run the packaged application                                                                                   |

Migration files 001-019 are unchanged. Development commands need no redundant
approval flags or hardcoded target arguments. Production migration and seed writes
require explicit `--production-approved --backup-confirmed --database=CONFIGURED_NAME`.
Do not attempt automated repair of partial migrations. Application startup never
performs DDL. Use an appropriately privileged database-scoped migration account;
production runtime privileges should be restricted separately through secure service
injection. Never copy development credentials into production.

Seed reruns do not reset existing administrator roles, passwords, MFA, sessions or
invitations. New administrators receive secure expiring activation invitations,
establish permanent passwords and enroll mandatory MFA. Seed creates no customer,
business, purchase, payment or entitlement records. Catalogue release gates remain
closed for unfinished products. Complimentary and internal testing authority remain
nonfinancial and server-scoped.

## Checkout and mail

Ordinary non-charging checkout requires:

```dotenv
APP_ENV=development
CHECKOUT_ENABLED=1
PAYMENT_PROVIDER=mock
```

It is independent of database name and operating system. Development-only plan
fixtures are seeded without releasing unfinished operational products. Production
rejects mock payments and remains closed until a real charging adapter is released.

`MAIL_TRANSPORT=smtp` routes legitimate transactional mail to all valid intended
recipients using the configured authenticated/TLS sender. There is no finite
recipient allowlist or per-address approval step. Queueing, retries, expiry,
idempotency, rate limits, browser/tenant authorization and SMTP acceptance checks
remain enforced. `MAIL_QUEUE_ENABLED=1` starts the supervised worker independently
of checkout. `MAIL_TRANSPORT=spool` captures privately without external sending.
Set a private absolute `MAIL_SPOOL_PATH` outside public/build folders, or use the
portable home-directory default. Captures may contain credentials; never publish them.

Already-completed development purchases can use **Request delivery again**, or:

```bash
node --import tsx scripts/resend-checkout-mail.ts --checkout=COMPLETED_REFERENCE --resend
```

This does not repeat payment or duplicate entitlements. Pending customers receive
fresh verification/setup credentials; activated customers receive confirmation only.
Remove `--resend` to inspect metadata without mutation. SMTP acceptance is not
confirmation of inbox receipt. Capture status never claims external delivery.

## Verification and historical state

Automated database suites use explicit private `TEST_ENV_FILE` configurations with
`APP_ENV=test`, dedicated `*_test` schemas and database-scoped credentials. They
replace inherited database/mail secrets, require private capture and never load
ordinary root `.env`. Test profiles are not alternate ordinary development profiles.
Unit tests require no database. Real macOS/Linux execution must be reported separately
from portable policy tests executed on Windows.

The architecture verification report records database initialization and preservation
status. Historical Phase 3 documents describe earlier checkpoints; their owner-profile,
XAMPP and recipient-approval instructions are superseded by this guide. Historical
backup/preservation operators retain original targets solely to prevent mistakes and
are not ordinary startup or initialization paths. No production deployment is authorized.
