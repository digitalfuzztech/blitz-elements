# Blitz Elements platform foundation

> Phase 2 correction: The frontend-only narrative below describes an earlier milestone. Task Manager now has connected pages and `backend/src/Services/TaskManager.php` persistence/authorization code; central identity, portal, memberships and billing also exist. Actual MySQL/provider integration remains unverified. See [local development](saas-roadmap/17-local-development-and-test-database.md) and [current results](saas-roadmap/18-security-regression-and-baseline-results.md). Formatting errors have been resolved. `npm run test:portfolio` now starts/stops its own preview and writes temporary artifacts. Guards remain UX-only; PHP independently authorizes requests.

The [multi-product architecture](platform-architecture.md) supersedes the original
standalone Task Manager model. Account access and My Products serve all products;
Task Manager is a product-specific application.

Phase 1 supplies navigation and empty screens, not authentication, persistence,
email, billing, or administrative capabilities. No fixtures are loaded. Public
product content remains in `src/data/`; application records will use separate
server services in a later phase.

## Local development

Use Node 24 LTS and the committed npm lockfile for this workflow:

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Open the local URL printed by Vite. No environment values are required for the
foundation. Run `npm run build` before `npm run typecheck` on a fresh checkout:
the build generates `src/routeTree.gen.ts`. Use `npm test` for route policy tests
and `npm run lint` for the existing repository lint check. Existing public/UI
files have a substantial formatting backlog; do not reformat the entire site
as part of application work.

With preview running, `npm run test:routes` checks every catalog slug, public
layout and Login entry, foundation routes/metadata, and invalid-route responses
against the built artifact. Pass a different origin with
`npm run test:routes -- http://127.0.0.1:4174` if needed. These HTTP checks do not
replace browser interaction or visual checks.

`npm run build` produces a Cloudflare-module artifact through the existing
Lovable/Nitro configuration. `npm run preview -- --ip 127.0.0.1 --port 4173` previews that artifact locally
using the pinned Wrangler dependency; it is not a deployment. The wrapper owns its plugins and may
use different output directories inside Lovable. Do not duplicate Start,
React, Tailwind, or Nitro plugins, and do not edit generated Wrangler files.
Production is confirmed as PHP/PDO and MySQL on shared hosting. This existing
worker preview is not the PHP-host production package. `npm run build:shared-hosting`
produces `dist/shared-hosting/`; use `npm run test:shared-hosting` for artifact/HTTP
checks and `npm run preview:shared-hosting` for local static preview. See
[the readiness report](shared-hosting-frontend-readiness.md) before upload.

The repository also contains `bun.lock`; both lockfiles are synchronized for the
added preview dependency. Existing application dependency versions are retained.
Keep the existing Lovable/Bun workflow when working in its editor; use npm for
the local workflow above.

Preview invokes Wrangler directly because this project's `vite preview` looks
for a Node artifact that Nitro does not produce, and Nitro's CLI preview fails
to spawn `npx` on Windows. This local command targets `.output`; Lovable builds
may instead use `dist`, so follow its managed preview workflow there.

Local preview pins compatibility date `2026-10-06` to the pinned Wrangler runtime;
Nitro otherwise generates today's date, which can exceed that binary's support.
Deployment compatibility must be checked against the production runtime before
release. The pinned Wrangler version also respects Bun's 24-hour release guard.
Stop local preview before rebuilding on Windows; its file watchers can lock the
output directory while Vite replaces the artifact.

## Routes and layout boundaries

| Area                    | Layout / entry                                                     | URLs                                                                                |
| ----------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| Marketing               | `src/routes/_public.tsx`, `src/components/layout/PublicLayout.tsx` | Existing `/`, catalogs and detail pages, `/contact`, `/book-demo`                   |
| Account access          | `src/routes/_auth.tsx`                                             | `/login`, `/forgot-password`, `/reset-password`, `/auth/complete`                   |
| Customer Portal         | `src/routes/portal.tsx`                                            | `/portal`                                                                           |
| Owner onboarding        | `src/routes/app.task-manager.setup.tsx`                            | `/app/task-manager/setup`                                                           |
| Task Manager            | `src/routes/app.task-manager._business.tsx`                        | `/app/task-manager`, with `/projects`, `/tasks`, `/reports`, `/settings` beneath it |
| WhatsApp AI Chatbot     | `src/routes/app.whatsapp-ai-chatbot.tsx`                           | `/app/whatsapp-ai-chatbot`                                                          |
| Platform administration | `src/routes/admin.tsx`                                             | `/admin`                                                                            |

`app.tsx` is a shared URL parent with an Outlet, not a business shell. Onboarding
therefore stays independent of the business sidebar. Underscore layouts are
pathless: marketing URLs do not change. The root retains document markup,
global CSS, query provider, errors and the skip link. Every page layout owns a
single `main` with `id="main"`. Add future routes through TanStack file routing;
never edit `src/routeTree.gen.ts` by hand.

`src/lib/routes.ts` checks route destinations against the generated tree.
`src/lib/route-access.ts` centralizes navigation policy. Router access starts as
`unconfigured`, which permits only the explicitly labeled foundation UI and
grants no account identity or permission. Auth fields and mutation controls are
disabled, and no callback tokens are consumed. A future verified session adapter
must replace this context; never infer identity from localStorage, a client flag,
or a URL. Once configured, anonymous visitors redirect to central login. Product
routes require active effective entitlements and matching product/business
memberships. Eligible unallocated purchases enter product-specific setup.
Platform-admin authority is independent of all customer purchases and roles.
Legacy `/app` links redirect to the portal or their Task Manager equivalents.

Guards are UX only. Each future server operation must validate inputs, session,
tenant membership and role independently. Private pages use `noindex, nofollow`;
that is not a security boundary. Preserve the existing server-function CSRF
middleware and test custom auth callbacks and cookie behavior separately.

## Environment contract

`.env.example` contains empty names only. `.env`, `.env.*` (except the example),
and `.dev.vars` are ignored. Never put credentials in `VITE_*`: the Vite wrapper
embeds that prefix in client bundles.

| Name                           | Intended use                                                              |
| ------------------------------ | ------------------------------------------------------------------------- |
| `VITE_APP_NAME`                | Optional non-secret public display label; reserved, currently unused      |
| `APP_ORIGIN`                   | Canonical application origin for future callbacks and invitations         |
| `DATABASE_URL`                 | Unused historical server scaffold; not the PHP/PDO configuration contract |
| `AUTH_SECRET`, `AUTH_BASE_URL` | Unused historical scaffold; no authentication provider selected           |
| `EMAIL_FROM`, `EMAIL_API_KEY`  | Reserved for the selected invitation/recovery email provider              |

No provider has been selected. `src/lib/env.server.ts` provides optional typed
validation of explicitly supplied server values and reports invalid variable
names without exposing values. It is not called until a server integration is
added. This unused TypeScript scaffold is not a production secret loader. PHP
will require its own private validated configuration; database credentials must
not be passed to the frontend build. Retire the unused names when that approved
implementation establishes the PHP configuration contract.

The confirmed backend is PHP/PDO with the existing MySQL database `blitz-auth` on
shared hosting. A production Node application server, PostgreSQL and Supabase are
not planned. The current Cloudflare build does not verify host compatibility.
See [the PHP implementation/deployment plan](php-mysql-backend-plan.md) and
[safe migration plan](mysql-migration-plan.md) before Phase 2. Node remains a
local/CI frontend build tool only.

## UI and future verification

The Task Manager shell, sidebar, business switcher, top bar and notifications
live in `src/components/task-manager/AppShell.tsx`. The central account menu and
account-access/portal UI live in `src/components/platform/`. Page headers/actions,
breadcrumbs, loading, empty, error, and denied states live in `PageStates.tsx`.
Use existing Blitz design tokens and UI primitives. Mobile navigation uses a
Radix sheet for focus trapping, Escape dismissal and focus return; menus and
popovers use the existing accessible primitives. Tables scroll on small screens.

No ProjectManager.com reference artifact was found in the repository. This phase
uses the requested workflow and compact navigation/table structure with original
Blitz UI; exact reference matching requires the actual reference.

Before connecting data, expand tests for server tenant isolation, invitations,
session lifecycle and role changes. Browser checks should cover all public
routes, direct links, invalid slugs, auth/onboarding boundaries, mobile navigation,
keyboard/focus behavior, and absence of invented records or success claims.
