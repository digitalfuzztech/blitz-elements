# PHP + MySQL implementation and deployment plan

> Phase 2 correction: The plan below is historical. PHP services, executable migrations, session/authentication, memberships, Khalti verification and Task Manager now exist. Their MySQL/provider operation and deployment remain unverified. Use [local development/testing instructions](saas-roadmap/17-local-development-and-test-database.md) and [current baseline results](saas-roadmap/18-security-regression-and-baseline-results.md); do not treat frontend-only statements below as current status.

Status: PHP backend remains proposed; Phase 2A static frontend build is implemented
and locally checked. Production
uses PHP/PDO and MySQL `blitz-auth` on shared hosting. No database connection, PHP
API or hosting deployment has been performed. Credentials must come from the host,
not guessed defaults. The [platform contract](platform-architecture.md) remains
authoritative for central identity, product entitlements and scoped roles.

## Verified frontend compatibility and Phase 2A results

- `package.json` builds with Vite; `vite.config.ts` uses the Lovable wrapper and
  `tanstackStart.server.entry: "server"`. It does not configure a static export.
- `src/server.ts` implements the current fetch/SSR entry. Generated
  `.output/nitro.json` identifies `cloudflare-module`; `.output/public` currently
  contains assets, not deployable route HTML. The worker cannot execute under PHP.
- `src/start.ts` protects TanStack server functions, not future PHP endpoints.
  Application source has no implemented server functions or database calls to port.
  Marketing content is local `src/data/` data; customer screens remain unconfigured.
- `/login`, `/portal`, the product routes, `/admin` and legacy redirects already
  exist. Preserve their components, URLs, branding and navigation.

TanStack Start supports a static SPA shell, with public-page prerendering for SEO.
This is the implemented frontend packaging path; local artifact/HTTP checks pass.
SPA mode does not make server-function dependencies static; future application
requests must use PHP APIs. See the [official SPA mode documentation](https://tanstack.com/start/latest/docs/framework/react/guide/spa-mode).

`vite.shared-hosting.config.ts` separately disables Nitro and uses Start's supported
prerender/SPA capabilities. `npm run build:shared-hosting` produces the public-only
`dist/shared-hosting/` package: 40 public pages, `_shell.html`, `404.html`, compiled
assets, robots/favicon, an unavailable-API JSON document and generated `.htaccess`.
Account, portal, product and admin routes render client-side through the shell.
The installed prerenderer deduplicates paths, so the shell mask uses `/portal`
to avoid colliding with the prerendered home page. This is a build-only mask.

`npm run test:shared-hosting` checks artifact contents and local HTTP routing;
`npm run preview:shared-hosting` starts a local static-only development server at
`http://127.0.0.1:4174`. It is test tooling, not a production Node requirement.
The original `npm run build` / `npm run preview` Cloudflare workflow is unchanged.
Build-time server modules remain in `dist/shared-hosting-build/server/`; never
upload that directory. Only `dist/shared-hosting/` is the public deployment package.

See [the Phase 2A readiness report](shared-hosting-frontend-readiness.md) for exact
commands/results, route rules, security checks, host requirements, manual browser
checks and rollback instructions. Browser hydration/interactions and the actual
provider's Apache/PHP behavior remain unverified; a successful static build alone
does not prove deployment compatibility or backend integration. Existing public
HTML includes titles/descriptions/canonical/Open Graph content. Existing relative
canonical URLs and external Google Fonts are preserved; no new SEO equivalence
claim or fabricated production sitemap origin is introduced.

## Proposed repository and host layout

These paths are a design, not directories or PHP files created by this correction.

```text
backend/
  composer.json                 dependency/autoload manifest
  bootstrap.php                 private configuration and service bootstrap
  config/config.example.php     names/documentation only; no credentials
  src/Http/                     Request, Router, JsonResponse, error handler
  src/Middleware/               session, CSRF, rate limits, customer/staff guards
  src/Auth/                     credentials, sessions, activation, recovery
  src/Authorization/            tenant/product entitlement and action policies
  src/Domain/                   identity, business, catalog, orders, memberships
  src/Products/TaskManager/      isolated product services (later phases)
  src/Products/WhatsAppChatbot/  isolated product services (later phases)
  src/Infrastructure/           PDO factory, repositories, mail, payment adapters
  routes/api.php                explicit versioned route registration
  public/index.php              only public PHP front controller
  migrations/                   reviewed versioned SQL and migration metadata
  bin/                          private migration/status/job commands
  tests/                        unit, API and disposable-MySQL integration tests
docs/
  platform-architecture.md
  php-mysql-backend-plan.md
  mysql-migration-plan.md

HOST (illustrative; actual paths must be confirmed):
  <account-private>/blitz-api/   backend code, vendor, migrations
  <account-private>/config/     production configuration, outside webroot
  <account-private>/var/        protected logs, sessions, temporary files
  <public-webroot>/             compiled HTML and assets only
  <public-webroot>/api/index.php  small bootstrap into private backend
  <public-webroot>/.htaccess    routing only, no credentials
```

Prefer environment variables supplied by the hosting control panel or a private
configuration file read by PHP. Confirm `open_basedir` permits the private path.
If outside-webroot storage is impossible, resolve a host-enforced deny rule and
test direct HTTP denial before deployment; never rely on an obscure filename.
Do not deploy repository `.env`, source, SQL, logs or dependency manifests into
public directories. Composer dependencies can be installed locally for the host's
PHP version and uploaded if Composer/SSH is unavailable on the host.

## Configuration contract (names only)

Configure these privately; do not paste secrets into chat or commit actual values.
`DB_NAME` is the confirmed database name **`blitz-auth`**. No other credential or
network value is known. Shared-host control-panel prefixes must be checked against
the actual database listing, without silently renaming the confirmed target.

| Names                                                                                                        | Purpose / host evidence required                                                                        |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `APP_ENV`, `APP_ORIGIN`                                                                                      | Production mode and exact HTTPS canonical origin                                                        |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`                                                    | Actual MySQL network and least-privilege runtime credentials; no localhost/root/blank-password defaults |
| `DB_SOCKET`, `DB_TLS_CA`, `DB_TLS_REQUIRED`                                                                  | Conditional socket/TLS settings according to the host's connection policy                               |
| `SESSION_NAME`, `SESSION_SAVE_PATH`, `SESSION_IDLE_SECONDS`, `SESSION_ABSOLUTE_SECONDS`                      | Private writable session storage and reviewed session lifetimes                                         |
| `LOG_PATH`, `TRUSTED_PROXY_ADDRESSES`                                                                        | Private logs; only explicitly trusted proxies may supply forwarded HTTPS/client IP information          |
| `MIGRATION_DB_USER`, `MIGRATION_DB_PASSWORD`                                                                 | Separate migration authority where host permits; never available to browser bundles                     |
| `MAIL_TRANSPORT`, `MAIL_FROM`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_ENCRYPTION` | Conditional SMTP configuration; provider/API alternative selected separately                            |
| `PAYMENT_PROVIDER`, `PAYMENT_API_SECRET`, `PAYMENT_WEBHOOK_SECRET`                                           | Reserved until a provider is selected; not required for foundation deployment                           |

Only non-secret display labels or an API path may enter frontend configuration.
The intended API is same-origin `/api/v1`; browsers never connect to MySQL.
Existing `.env.example` and unused `src/lib/env.server.ts` are Phase 1 scaffolding,
not a PDO configuration contract. `DATABASE_URL`, `AUTH_SECRET`, `AUTH_BASE_URL`
there do not select a backend/provider; retire or replace those unused names in
the approved implementation step. Do not load PHP credentials into Vite's build
environment, especially `VITE_*` values, which become public bundle content.

## Request handling and security boundaries

Use one PHP front controller with explicit HTTP method/path routing, JSON content
type, bounded body size, structured validation and consistent JSON errors. Return
appropriate 400/401/403/404/409/422/429/500 statuses, a stable error code and request
ID; never return SQL, connection details, stack traces or passwords. Disable public
PHP error display; log sanitized operational details privately, without credential,
cookie, token or payment payload dumps. Unknown API routes return JSON 404 and
never fall through to the frontend shell.

The PDO factory requires explicit settings, UTF-8 (`utf8mb4`), exceptions,
associative fetches and native prepared statements where supported. Avoid
persistent connections initially. Bind values, allowlist dynamic identifiers/sort
fields, and use transactions for multi-record mutations. Catch connection failures
at the HTTP boundary without exposing the exception text. See the official
[PDO constructor](https://www.php.net/manual/en/pdo.construct.php) and
[PDO attributes](https://www.php.net/manual/en/pdo.setattribute.php) documentation.

Use PHP-managed server sessions with cookie-only IDs, strict mode, HTTPS Secure,
HttpOnly, SameSite=Lax and host-only scope. Regenerate IDs on login/privilege
changes; implement idle/absolute expiry and server-side logout/revocation. Store
private session files plus revocation metadata, or a reviewed MySQL session
handler if the host cannot isolate files. Never put trusted identity or roles in
browser storage. Hash passwords with `password_hash`, verify with `password_verify`
and rehash when appropriate. Activation/recovery tokens are cryptographically
random, stored only as hashes, expiring and single-use. Recovery responses must
not enumerate accounts. See [PHP session security settings](https://www.php.net/manual/en/session.security.ini.php).

Provide a session-bound CSRF token for all cookie-authenticated mutations,
including login/logout; validate Origin against the canonical origin as an
additional check. SameSite is supplementary, not the CSRF mechanism. GET requests
must not mutate records. Use rate limits for login, recovery and token consumption,
stored persistently enough to work across requests. Limit/sanitize user input and
encode output; any later upload needs content validation and private storage.

Every protected request resolves the central identity on the server. Portal APIs
require identity; product APIs additionally validate active entitlement and exact
product/business membership on every read, write, report/export and job. Derive
ownership from the business/product owner pointer. Deny by default; roles in one
product do not transfer to another. Unallocated verified purchases permit only
their own onboarding. Customer-provided business/product IDs are selectors, not
authority. Tenant-scoped queries and object-level checks prevent cross-business
access. Client route guards remain UX only.

Staff endpoints require separate provisioned platform-administrator authority and
a separate staff session context; purchasing products/profile edits cannot grant
it. Audit ownership transfers, staff actions and changes to memberships/licenses.
Never implement an unrestricted customer-to-staff switch.

Proposed API namespaces: `/api/v1/auth/*`, `/api/v1/account/*`,
`/api/v1/portal/products`, `/api/v1/businesses/*`,
`/api/v1/products/task-manager/*`, `/api/v1/products/whatsapp-ai-chatbot/*`,
`/api/v1/admin/*`. Separate provider webhook endpoints require signature verification
and event deduplication, not browser session/CSRF credentials. No payment or email
provider has been selected and none is implemented here.

## Shared-host release procedure

1. Confirm PHP/PDO, MySQL/version/permissions, HTTPS, webroot/private paths, rewrites,
   upload limits, outbound access, cron and backup/restore capability with the host.
2. Run `npm run build:shared-hosting` and `npm run test:shared-hosting` locally/CI.
   Preserve public prerendered pages and use a non-personalized shell for account,
   portal, product and admin routes. Never embed session/customer data at build time.
3. Package private PHP code/dependencies separately from public HTML/assets and the
   API bootstrap. Install private configuration through the host, not Git or Vite.
4. Rehearse database migrations on a restored staging copy following the
   [migration plan](mysql-migration-plan.md). Production migration is a separately
   reviewed action; deployment of a frontend does not prove backend connectivity.
5. Deploy on one HTTPS origin. Apache/LiteSpeed rewrites must route `/api/*` to PHP
   first, serve existing assets/public HTML next, then serve the shell for known
   application routes. Exclude missing assets from shell fallback. Keep unknown
   public paths at HTTP 404; preserve legacy route redirects and all catalog slugs.
   If the host uses Nginx, obtain equivalent host-managed rules instead of assuming
   `.htaccess` works. Subdirectory hosting needs explicit asset/router base paths.
6. Validate direct links, hydration, cookies, API JSON errors, 404s, cache headers
   and HTTP denial of private files. Cache fingerprinted assets; do not cache
   authenticated API responses in shared caches. Keep an asset/release rollback
   package; schema rollback must never mean dropping customer data.

The static export and proposed Apache rules are generated by Phase 2A; they have
not been deployed or executed on the actual host. Current `npm run preview`
remains a local Cloudflare-artifact preview; `npm run preview:shared-hosting`
serves static files locally and emulates the routing policy without executing PHP.
Background email/payment reconciliation should use bounded cron jobs/outbox work,
not assume an always-running worker process is available on shared hosting.

## Ordered implementation and test gates (approval required)

1. Hosting inventory and static deployment proof: preserve all routes and verify
   production-equivalent rewrites, HTML/SEO, responsive navigation and accessibility.
2. Private PHP bootstrap/configuration, PDO factory, router/errors and migration
   tooling; establish disposable MySQL test infrastructure before production writes.
3. Central authentication/session/CSRF and activation/recovery; then real portal
   session state. No fabricated purchase/license data while payments are absent.
4. Catalog, business/product membership, owner invariants and server policies;
   test revoked/expired access and cross-tenant/product denial.
5. Separately approved orders, signed payments, entitlements and reconciliation;
   idempotency, tampered return URLs and concurrent owner/onboarding tests.
6. Product features independently, then reporting, workload and audited staff tools.

Use PHP unit tests for validators/policies; API tests for methods/errors/session
rotation/CSRF/token replay/rate limits; real disposable MySQL integration tests for
FKs, transactions and migration reruns/partial failures. Test tenant/product ID
tampering, entitlement revocation and staff/customer isolation. Keep existing
frontend typecheck/build/route-policy tests, add browser tests for actual PHP flows
when implemented, and inspect built assets for secret leakage. Fixtures belong
only to isolated tests, never production account screens or the existing database.

Open hosting questions: exact provider/plan; supported PHP and MySQL versus MariaDB
versions; PDO/native prepares; charset/collation and InnoDB; actual connection/TLS
requirements; private paths and session permissions; SSH/Composer availability;
rewrite rules; HTTPS/proxy setup; resource quotas; cron; outbound mail/provider
access; webhook reachability; backup/restore and migration privileges. No answers
are inferred from local PHP, phpMyAdmin access or a successful frontend build.
