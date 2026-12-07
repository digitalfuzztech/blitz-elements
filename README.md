# Welcome to your Lovable project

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
and [safe MySQL migration plan](docs/mysql-migration-plan.md). Backend sections remain proposals;
no authentication or database integration is implemented yet.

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
PHP configuration. No PHP API is implemented; `/api/*` is explicitly unavailable.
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
