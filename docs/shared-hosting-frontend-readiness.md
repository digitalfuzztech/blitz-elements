# Phase 2A — shared-hosting frontend readiness

> SaaS Phase 2 correction: This is a historical static-build report, not current platform capability. PHP implementations now exist. Static-only packaging still excludes a working API; `package:deployment` builds a separate public/private PHP candidate. Current verification is in [report 18](saas-roadmap/18-security-regression-and-baseline-results.md). Deployed Apache, MySQL and provider behavior remain unverified; no deployment is authorized by this report.

Date: 2026-10-14. Static artifact and local HTTP checks pass. **Provider deployment,
Apache execution and browser interactions are not verified.** No PHP API, database
connection, authentication, payment, migration, commit or deployment was performed.
The [platform contract](platform-architecture.md) and
[PHP backend plan](php-mysql-backend-plan.md) remain authoritative.

## A. Findings and baseline

Inspected the five required architecture/foundation documents, `package.json`,
`package-lock.json`, `bun.lock`, `vite.config.ts`, route tree/router/root layouts,
`src/server.ts`, `src/start.ts`, unused `src/lib/env.server.ts`, public metadata and
assets, tests, route smoke script and installed wrapper/framework implementation.
Git was already dirty with Phase 1/public-page changes, relocated routes and
untracked foundation files/docs. Those edits are retained; this phase adds only
the files listed below. No lockfile/dependency or existing component changes.

Installed versions: React Start 1.168.37, React Router 1.170.20, Vite 8.2.0,
Lovable wrapper 2.9.0, Nitro 3.0.260603-beta. The wrapper supplies Start, React,
Tailwind and Nitro plugins and defaults Nitro to `cloudflare-module`, explaining
the current worker artifact. Its installed API supports `nitro: false`.

The existing site uses request-time SSR in the worker. Catalog loaders read local
arrays and are also usable client-side; no server functions, runtime data loaders,
Cloudflare business APIs or PHP services were found. The unused server-only env
validator is not imported by the client. Current platform routes display explicitly
unconfigured UI. Request middleware/SSR error handling are build-time only for
the static target and cannot protect future PHP endpoints.

TanStack's supported [prerendering](https://tanstack.com/start/latest/docs/framework/react/guide/static-prerendering)
and [SPA shell](https://tanstack.com/start/latest/docs/framework/react/guide/spa-mode)
provide the selected strategy. The build uses SSR locally to generate public HTML;
the shipped package does not require an SSR runtime. Future private data must be
fetched client-side from authorized PHP endpoints, never serialized into static
pages. No request-time personalized HTML, dynamic server routes or Start server
functions are available on this target.

Baseline passed: `npm ls --depth=0`, typecheck, all 10 policy tests, original build,
40 public/19 foundation/5 invalid-route Cloudflare HTTP checks. Baseline full lint
failed with 913 errors and 7 warnings. This phase does not reformat existing UI.

## B. Files changed

| File                                        | Purpose                                                                                                                      |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `vite.shared-hosting.config.ts`             | Separate Nitro-free Start prerender/SPA build; original `vite.config.ts` untouched                                           |
| `scripts/shared-hosting-routes.mjs`         | Exact catalog-derived public routes, known platform routes and legacy destinations                                           |
| `scripts/shared-hosting-routes.d.mts`       | Type declarations for the shared route manifest                                                                              |
| `scripts/package-shared-hosting.mjs`        | Validate client files and package only public output; generate Apache rules, 404 shell and explicit API-unavailable document |
| `scripts/preview-shared-hosting.mjs`        | Local static file server emulating the proposed routing policy; no PHP execution                                             |
| `scripts/test-shared-hosting.mjs`           | Artifact, metadata, HTTP route/asset, API exclusion and private-path checks                                                  |
| `package.json`                              | Add three dedicated scripts without changing dependencies or existing commands                                               |
| `tsconfig.json`                             | Include the separate configuration in the existing typecheck                                                                 |
| `README.md`                                 | Build/upload instructions while retaining Cloudflare commands                                                                |
| `docs/php-mysql-backend-plan.md`            | Replace proposed-only frontend statements with actual Phase 2A results                                                       |
| `docs/platform-architecture.md`             | Link the implemented static target and remaining verification boundaries                                                     |
| `docs/task-manager-foundation.md`           | Document the new local build/preview workflow                                                                                |
| `docs/shared-hosting-frontend-readiness.md` | This report, deployment/rollback procedure and verification gaps                                                             |

## C. Commands and verification

Use the committed npm lockfile, Node 24 and `npm ci` on a fresh checkout. This
session used existing installed dependencies; it did not reinstall them. The
repository's Bun lockfile and Lovable workflow remain intact.

```sh
npm ls --depth=0
npm run typecheck
npm test
npm run build
npm run preview -- --ip 127.0.0.1 --port 4173
npm run test:routes
npm run build:shared-hosting
npm run test:shared-hosting
npm run preview:shared-hosting
```

Stop preview before rebuilding on Windows to avoid locked output. The new tests
start and stop their own static-only server on an ephemeral loopback port; port
4174 is for interactive preview. No production Node process is required.

| Check                        | Actual result                                                                                                                                  |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency tree              | `npm ls --depth=0` passed; no dependency changes                                                                                               |
| TypeScript                   | `npm run typecheck` passed including new build config                                                                                          |
| Policy tests                 | `npm test`: all 10 passed, outcomes unchanged; UX-policy tests only                                                                            |
| Cloudflare build             | `npm run build` passed before and after implementation                                                                                         |
| Cloudflare HTTP smoke        | 40 public routes, 19 foundation/legacy routes, 5 not-found checks passed                                                                       |
| Shared-host build            | `npm run build:shared-hosting` passed, repeated successfully                                                                                   |
| Static HTTP/artifact checks  | 40 public routes twice, 13 platform shells twice, 6 redirects, 7 HTTP 404s, 3 API exclusions, 7 private-path denials, 70 asset requests passed |
| Scoped lint                  | ESLint passed on the new config and four new `.mjs` scripts                                                                                    |
| Formatting                   | Prettier check passed on all 13 changed/added files                                                                                            |
| Full lint                    | Pre-existing 913 errors and 7 warnings remain; no new scoped failures                                                                          |
| Browser connection inventory | No enabled browser/app connections returned; browser tests unavailable                                                                         |

Existing npm `min-release-age` and Vite tsconfig-path plugin notices remain.
Rebuilds reproduce the route/asset inventory; serialized SSR timestamps in HTML
mean that byte-for-byte identical HTML is not promised. No real-host result or
PHP/backend test is inferred from these checks.

## D. Artifact and rendering

Upload candidate: **contents of `dist/shared-hosting/`**, not its parent directory.
Inspected inventory: 42 HTML files (40 public pages, shell and 404), 66 JavaScript
files, one CSS file, one PNG logo, favicon, robots.txt, `.htaccess` and one JSON
unavailable-state document. No local font files existed; the original Google
Fonts stylesheet/preconnect URLs remain external and require network access.

All current public routes are prerendered: `/`, `/contact`, `/book-demo`, and the
four catalog indexes plus every slug in `src/data/products.ts`, `services.ts`,
`solutions.ts`, `industries.ts` (40 total). Tests verify H1, public footer, Login
entry, title, description, canonical and Open Graph markup in each HTML page.
Relative canonical/OG URLs retain their existing limitations; no sitemap existed
in the old public artifact, so a new production origin/sitemap is not invented.

Client-rendered routes: `/login`, `/forgot-password`, `/reset-password`,
`/auth/complete`, `/portal`, `/app/task-manager`, its `/setup`, `/projects`, `/tasks`,
`/reports`, `/settings`, `/app/whatsapp-ai-chatbot` and `/admin`. They use
`_shell.html` with generic Blitz Elements title and noindex metadata, not static
account/customer content. JavaScript is needed for those screens and their final
route headings/metadata. Root-relative assets assume domain-root deployment;
subdirectory hosting is not supported by the current package without adjustment.

The installed prerender queue deduplicates paths. A `/` shell mask collides with
the explicit public home page and silently omits the shell; using `/portal` as the
build-only mask produces a separate `_shell.html`. The package checks that it
exists and contains only the root shell. This edge case and installed versions
must be rechecked when dependencies change.

Build-only `dist/shared-hosting-build/server/` is not copied into the upload
package. The artifact is genuinely static HTML/assets, suitable as a candidate
for PHP shared hosting; actual host compatibility and browser hydration still
need acceptance checks. No worker is renamed or used by the static preview.

## E. Routes and Apache rules

The complete proposed `.htaccess` is generated at `dist/shared-hosting/.htaccess`
from the route manifest. It targets domain-root Apache 2.4 with mod_rewrite,
allowed Options overrides and the END flag; compatible LiteSpeed behavior must
be confirmed. Rules disable indexes/MultiViews, deny dot/private file paths,
preserve `.well-known` challenges, and apply in this order:

1. `/api/*` goes to `api/index.php` only when that future PHP file exists. While
   absent, HTTP 503 uses `api-unavailable.json`, explicitly forced to JSON MIME.
   API requests never get the React shell. No PHP API file exists in this phase.
2. Legacy routes return 307 preserving query strings: `/app` → `/portal`,
   `/app/setup` → `/app/task-manager/setup`, and `/app/projects`, `/app/tasks`,
   `/app/reports`, `/app/settings` → the corresponding Task Manager subroutes.
   Existing TanStack redirects still apply during client-side navigation.
3. Exact public URLs internally serve their generated `index.html` files before
   directory processing, avoiding unnecessary trailing-slash redirects.
4. Other existing files/directories are preserved. Known platform URLs get the
   shell; there is no blanket `/app/*` fallback for nonexistent product routes.
5. Unknown routes and missing assets return true HTTP 404 using `404.html`.
   The browser retains the requested URL so React can show its existing not-found
   experience. No-JavaScript visitors receive shell HTML, not a full React 404 UI.

Automated local HTTP tests check each public URL twice (direct load/refresh
equivalents), every canonical shell twice, all six redirects, unknown public
slugs/root/product routes and missing assets. They also request every emitted
asset plus robots/favicon, API exclusions and private paths. **These tests emulate
the policy in Node; they do not execute Apache rewrite directives.** The unchanged
Cloudflare smoke checks separately verify its SSR UI states and central login
branding. Static/browser-rendered login branding remains a manual browser check.

No browser tests were run. To reproduce manual acceptance, run the static preview
and visit `/`, `/products/whatsapp-automation`, `/industries/healthcare`,
`/solutions/need-more-leads`, `/services`, `/contact`, `/book-demo`, `/login`,
`/portal`, `/app/task-manager/tasks`, `/app/whatsapp-ai-chatbot` and `/admin`.
Refresh each nested URL; verify headings/styles/images and no console/network
errors. Use the public Login link, portal links and product sidebar for client
navigation, then browser Back/Forward. Confirm exact central Blitz Elements login
branding, disabled/unconfigured account/product controls and no success claims.
At mobile width, test menu open/close, keyboard focus and Escape. Visit each legacy
URL, an invalid catalog slug and unknown route; confirm redirects/404 UI and status.
Repeat these checks on staging Apache with the generated rules before deployment.

## F. Security and private files

Packaging fails on unreviewed file extensions, symlinks, source-map references,
known credential/config markers and selected server-runtime markers. Tests confirm
no `.map`, PHP, SQL, TS/TSX or server `.mjs` files in the public package, and assets
have no emitted known credential/server markers. This is a targeted check, not
a guarantee against every possible future secret. Never pass private values to
Vite. The isolated configuration disables wrapper env injection and reserves an
unused env prefix; current application code does not consume it.

No credentials/configuration files or private business/customer records are
present in the inspected artifact. Browser policy/catalog code is intentionally
public and grants nothing; PHP must authorize all future reads/writes. Client
route availability, noindex and disabled controls are not security enforcement.
Do not add Start server functions to this target without a new architecture review.

Never upload `.env*`, `.dev.vars`, `.git`, `src/`, `node_modules/`, lockfiles,
build-only server modules, `.output/`, private PHP code/config/vendor, SQL,
logs, backups or sessions. File deny rules are defense in depth, not a substitute
for keeping private material outside the document root.

## G. Deployment and rollback (not performed)

```text
<account-private>/blitz-api/          future PHP code/vendor/migrations
<account-private>/config/            private actual hosting configuration
<account-private>/var/               logs/session/temporary storage
<document-root>/                     contents of dist/shared-hosting/
<document-root>/api/index.php        future minimal PHP bootstrap only
```

The same-origin API namespace is `/api/v1`. Actual PHP routing must resolve that
prefix and return JSON 404 for unknown API endpoints, independently of frontend
rules. Existing MySQL database `blitz-auth` stays untouched; host/user/password
are actual provider configuration, never inferred defaults or browser settings.

Before any upload, inventory and back up the host's current files and `.htaccess`.
Review/merge host rules rather than overwriting unrelated rules, `.well-known`,
email/control-panel files or an existing `api/` directory. Compare only files
owned by this frontend release; do not recursively sync-delete the document root.
Upload fingerprinted assets first, then HTML/rules during an agreed release window.
Keep previous assets until cached older HTML can no longer reference them.

For rollback, restore the previous owned HTML/static files and merged `.htaccess`
from the release backup, retaining both asset generations as needed. Do not
overwrite PHP/private configuration or modify/drop database tables. An atomic
release-directory switch is optional only if the host supports it; not assumed.

If outside-webroot storage is forbidden, first obtain provider-level access-deny
rules for a dedicated private directory and test direct/encoded HTTP access on
staging. If the denial cannot be established, deployment is blocked; do not put
credentials in a merely hidden public file. No such fallback is implemented here.

## H. Hosting requirements still unverified

- Exact provider/plan; supported PHP version, PDO/PDO MySQL and MySQL/MariaDB version.
- Apache 2.4 or equivalent; mod_rewrite, AllowOverride/Options/END, custom error
  documents, JSON MIME handling, DirectoryIndex and the proposed API structure.
- Domain-root hosting, HTTPS/TLS, trusted proxy arrangement and cookie origin.
- Private storage outside document root, `open_basedir`, file/directory ownership,
  writable private session/log paths and safe permissions.
- Actual DB hostname/port/socket, user and privileges; connection/TLS requirements.
- Request/upload size, execution time, memory/process/connection limits.
- SSH/Composer or local dependency upload; cron; outbound email/service access;
  later payment webhook reachability; complete backup and tested restoration.

Do not send secrets in chat/Git. Local PHP 8.4.23 with PDO MySQL does not establish
any of these provider capabilities. Nginx requires equivalent host-managed rules;
`.htaccess` alone is insufficient. Subdirectory hosting needs a separate tested
base-path configuration. These are explicit deployment constraints, not invented
provider features.

## I. Remaining blockers and approval gate

Frontend packaging is implemented and locally checked. Complete browser/manual
checks and production-equivalent Apache staging tests before calling it hosting-
validated. Confirm provider capabilities/private configuration and backup access,
then review the PHP session/API and non-destructive migration contracts before
backend implementation. Public content changes require rebuilding; new routes
must update the manifest/tests. Dynamic account data must remain client-rendered
and PHP-authorized. No request-time SEO/personalization is available in this build.

Stop at Phase 2A. Authentication, tables, MySQL connections, billing, commits and
deployment require the next explicit approval; none were started here.
