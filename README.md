# Blitz Elements

Current status (SaaS Phase 2): React/TanStack/Tailwind frontend with a same-origin PHP/PDO MySQL backend. Identity, verification/recovery, portal, product memberships, Khalti reconciliation and Task Manager are implemented in source. Local checks verify unit/HTTP behavior; actual MySQL persistence, SMTP, Khalti and deployed Apache behavior remain unverified. WhatsApp signature/challenge verification exists but message processing intentionally returns unavailable. CRM, AI and All In One remain planned. Public inquiry forms validate locally without sending data.

See [current architecture](docs/saas-roadmap/02-current-system-architecture.md), [Phase 2 report](docs/saas-roadmap/16-phase-2-stabilization-report.md) and [local development/test database instructions](docs/saas-roadmap/17-local-development-and-test-database.md). PHP uses private configuration/environment, not automatic root `.env` loading. Never place server secrets in VITE variables.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Open your project in the [Lovable editor](https://lovable.dev) and keep building.

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: connect the project to GitHub and every change made in Lovable is committed straight to your repository.
- **Full ownership**: this code is yours. Push to your repository and your changes sync back into Lovable, ready for your next prompt.

## Development

For Blitz Elements local setup, environment variables, route/layout boundaries,
and validation commands, see [the foundation guide](docs/task-manager-foundation.md).
See [the multi-product architecture](docs/platform-architecture.md) for central
identity, My Products, product entitlements and scoped roles. Production backend
technology is PHP/PDO with MySQL (`blitz-auth`) on shared hosting; Node/npm are
frontend build tools only. See the [PHP implementation and deployment plan](docs/php-mysql-backend-plan.md)
and [safe MySQL migration plan](docs/mysql-migration-plan.md). Older design documents contain historical proposals; current implementation and Phase 2 verification reports take precedence.

## PHP shared-hosting frontend build

```sh
npm ci
npm run build:shared-hosting
npm run test:shared-hosting
npm run preview:shared-hosting
```

Upload only the contents of `dist/shared-hosting/` after provider validation and
deployment approval. This package contains prerendered public pages, a React
platform shell, assets and proposed domain-root Apache 2.4 rules. Never upload
`dist/shared-hosting-build/server/`, `.output/server/`, environment files or private
PHP configuration. This static-only package excludes a working API. `npm run package:deployment` builds a separate PHP candidate with public bootstrap and private backend/vendor after Composer setup; it does not deploy.
See [the readiness/deployment report](docs/shared-hosting-frontend-readiness.md)
for host requirements, route tests, manual browser checks and rollback steps.

The existing Cloudflare commands remain `npm run build` and
`npm run preview -- --ip 127.0.0.1 --port 4173`. Both preview commands run locally;
the shared-hosting frontend needs no production Node server.

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Built with

- TanStack Start
- TypeScript
- React
- Tailwind CSS
