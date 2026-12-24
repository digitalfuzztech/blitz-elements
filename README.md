# Blitz Elements

Native TypeScript platform foundation built with TanStack Start, React, Tailwind
and MariaDB. It supports centralized authentication/MFA, customer onboarding,
non-charging development checkout, administrator workspaces, internal product
testing and complimentary customer access. Technical gates remain closed for
unfinished product modules.

## Development

Use Node.js 22 and a running local MariaDB installation on Windows, macOS or Linux.
XAMPP is optional. Create a database and a password-protected database-scoped user.

```bash
git clone <repository-url>
cd blitz-elements-main-codex
npm ci
```

Copy `.env.example` to `.env`, configure the database, fresh encryption key, mail
transport and administrator contacts, then run:

```bash
npm run db:migrate
npm run db:seed
npm run dev
```

Open the configured `APP_URL` (normally `http://localhost:3001`). See the
[development guide](docs/local-development.md) for configuration precedence,
commands, seeding, mail, production controls and isolated tests. The
[architecture verification report](docs/configuration-architecture.md) records the
completed local database handover and verification results.

```bash
npm run db:check
npm run db:status
npm run mail:process
npm run typecheck
npm run typecheck:backend
npm test
npm run lint
npm run build
npm start
```

Root `.env` is the sole ordinary private configuration. No machine-specific owner
profile, hardcoded database name or recipient allowlist is required. Production
uses securely injected process environment and rejects mock payments. Keep every
server secret out of Vite/public fields, build artifacts, logs and Git.

Historical PHP/shared-hosting and Phase 3 audit documents remain reference evidence;
they are not the current ordinary setup workflow. Deployment, production changes,
Git pushes and history rewriting are not authorized by local development work.

## Lovable

This project remains connected to [Lovable](https://lovable.dev). Preserve published
Git history and keep the connected branch working; do not force-push or rewrite
already-published commits.
