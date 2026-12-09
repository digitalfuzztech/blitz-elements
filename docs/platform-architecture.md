# Blitz Elements multi-product platform

> Phase 2 correction: The earlier contract below is historical design context. PHP authentication, portal, memberships, payments and Task Manager are now implemented in `backend/src/`; `src/lib/api.ts` supplies verified session context when configured. MySQL/SMTP/Khalti operation remains externally unverified. WhatsApp messaging is deliberately disabled; CRM/AI/bundle architecture remains planned. The source-backed [current architecture](saas-roadmap/02-current-system-architecture.md) and [Phase 2 results](saas-roadmap/18-security-regression-and-baseline-results.md) supersede frontend-only statements and proposed entities below. Guest claims and multi-item orders remain proposals, not implemented features.

This contract supersedes the original standalone Task Manager model. It describes
the future backend; this correction implements only routing, UI and UX policies.

## Verified state

`/login` and all recovery/callback pages belong to central Blitz Elements account
access. `/portal` is Customer Portal / My Products. Task Manager lives under
`/app/task-manager`; `/app/whatsapp-ai-chatbot` is an independent empty foundation.
`/admin` remains separate. No identity, purchase, payment success, subscription,
or entitlement is fabricated. Catalog entries in `src/lib/product-catalog.ts`
are public definitions, not customer grants. Marketing catalog slugs remain intact
and are independent of entitlement product IDs.

There is no implemented authentication, payment, activation, database, webhook,
or customer history service. No MySQL connection, PHP API, PostgreSQL or Supabase
is introduced. Router context remains `unconfigured`.

## Intended customer journey

1. Browse the public site, select a product, create an order and complete checkout.
2. Associate the order with one central Blitz Elements identity. Linking an existing
   identity requires verified ownership; an unverified matching email is insufficient.
   Guest purchases use a secure, expiring claim flow.
3. Verify payment server-side using a signed provider event/API, validate the order,
   amount, currency and product, and deduplicate provider events before granting
   access. A browser checkout return URL is never payment proof.
4. If needed, activate the central account using a hashed, expiring, single-use token.
   Never email plaintext passwords. Activation does not itself verify payment.
5. Sign in at `/login`, then go to `/portal`. Authentication callbacks are platform
   callbacks and cannot silently create product entitlements.
6. Show every effective product entitlement for the verified identity. Active grants
   can offer Open Product; pending activation, expired, suspended, revoked and
   renewal-required states offer only the applicable activation/renewal/support action.
7. Selecting a product and business verifies the entitlement and exact product/business
   membership server-side. Repeat checks on every API read/write, aggregate and export.

An account with Task Manager and chatbot licenses can access both when its relevant
memberships permit. Task Manager alone never grants chatbot access. Catalog visibility
or knowledge of a dashboard URL does not grant authorization.

## Separate concepts and proposed MySQL entities

| Concept                    | Future entity and responsibility                                                                                      |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Central user identity      | `User`, `AccountCredential`, `Session`, `ActivationToken`, `RecoveryToken`: reusable account independent of purchases |
| Business / organization    | `Business`: tenant information, not a user's identity or universal role                                               |
| Product catalog            | `Product`: stable ID/code and lifecycle; separately versioned offers/pricing                                          |
| Customer order             | `Order`, `OrderItem`: purchaser/claim, product, price/currency and allocation; an unpaid order grants no access       |
| Payment                    | `Payment`, `PaymentEvent`: verified provider state, unique event deduplication and reconciliation                     |
| Entitlement / subscription | `ProductEntitlement`, `Subscription`: license subject, product, optional business allocation, validity and revocation |
| Product membership         | `ProductMembership`: unique `(userId, businessId, productId)`, membership status and ordinary role                    |
| Product ownership          | `BusinessProduct`: unique `(businessId, productId)`, one non-null owner membership reference                          |
| Product application        | Task Manager projects/tasks and independent chatbot records, scoped to business/product                               |
| Platform administrator     | `PlatformAdministrator` and dedicated audited staff/session authority, independent of customers and business owners   |

Exactly one owner applies to each enabled **business/product** association. Derive
ownership exclusively from its single owner pointer; store ordinary membership roles
separately. The owner reference must identify membership in that same business/product.
Create the initial membership and association atomically. Ownership transfer locks and
updates the association in one transaction; reject deleting the owner membership until
transfer succeeds. MySQL uniqueness/foreign keys enforce references, supplemented by
server transaction validation for cross-record invariants. MySQL does not provide deferred
constraints, so insertion order and references must be designed accordingly.

The same identity may own Task Manager and be a member/viewer in the chatbot, including
within the same business. Membership alone does not create a license; purchase alone
does not grant access to existing business data. A verified unallocated active purchase
can enter its own product onboarding, which atomically binds license and initial owner.
Team members may receive effective access through a licensed business and their
product membership. The verified session adapter derives those effective grants.

## Routes and UI

| Area                    | Canonical route / source                                                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Marketing               | Existing public URLs; `src/routes/_public.*`                                                                                                       |
| Central account access  | `/login`, `/forgot-password`, `/reset-password`, `/auth/complete`; `src/routes/_auth.*`, `src/components/platform/AuthLayout.tsx`, `AuthPages.tsx` |
| Customer Portal         | `/portal`; `src/routes/portal.tsx`, `src/components/platform/PortalPage.tsx`                                                                       |
| Task Manager onboarding | `/app/task-manager/setup`; `src/routes/app.task-manager.setup.tsx`                                                                                 |
| Task Manager dashboard  | `/app/task-manager`, plus `/projects`, `/tasks`, `/reports`, `/settings` beneath that prefix; `src/routes/app.task-manager._business.*`            |
| Chatbot dashboard       | `/app/whatsapp-ai-chatbot`; `src/routes/app.whatsapp-ai-chatbot.tsx`                                                                               |
| Platform administration | `/admin`; `src/routes/admin.tsx`                                                                                                                   |

Legacy bookmarks remain functional: `/app` redirects to `/portal`; `/app/setup`,
`/app/projects`, `/app/tasks`, `/app/reports`, `/app/settings` redirect to their Task
Manager equivalents. Aliases add no independent authorization system; the destination
product policy applies. `app.tsx` is only an Outlet parent.

The central account menu returns to My Products and platform account settings.
The current portal shows unavailable identity/purchases, catalog previews with disabled
Open Product actions, unavailable profile/security and order/subscription sections, and
support via the existing Contact route. It cannot classify catalog entries as unpurchased
or invent active grants. Activation and renewal controls await real service state.

## Authorization boundary

`src/lib/route-access.ts` defines a navigation-only context with central `userId`,
effective entitlements, memberships and selected businesses keyed by product.
No hardcoded user populates the router. Platform staff uses a separate
`platform-staff` principal with its own administrator ID, not a customer profile
flag. Synthetic records exist only in tests.

- Portal requires identity, not a product purchase.
- Product access requires an active grant matching the product and selected business,
  plus membership matching both. Expired/revoked/pending/suspended grants cannot open it.
- Owner setup requires an unallocated active purchaser grant or ownership of the specific
  licensed business/product. Ownership in another product does not count.
- Admin requires dedicated verified staff authority. Never derive it from a purchase,
  profile field or business role; staff authority does not bypass product policies.

These guards are UX only. Every future server operation resolves sessions and licenses
itself, validates input/tenant/product, enforces action-level roles, and rechecks revocation.
Use CSRF protection, secure HttpOnly cookies, expiring tokens/replay prevention, scoped
caches and audited payment, entitlement, membership, ownership and staff changes.
Identity activation, payment confirmation, subscription lifecycle and membership remain
distinct state machines. No private route metadata or client context is a security boundary.

## Confirmed backend and shared-hosting deployment

**Confirmed by the customer:** PHP with PDO for authentication, authorization,
business logic and database access; MySQL database **`blitz-auth`**, already created
in phpMyAdmin; deployment to shared hosting. PostgreSQL, Supabase and a production
Node.js application server are not part of the target architecture. Node/npm remain
local or CI frontend build tools only. These confirmations are requirements, not
evidence that a database connection or backend has been tested.

**Verified repository evidence:** TanStack Start SSR, `src/server.ts` fetch adapter,
Nitro Cloudflare-module build and Wrangler local preview. No provider/plan, PHP app,
`.htaccess`, cPanel runtime declaration, MySQL configuration or verified hosting access
is supplied. Worker output does not prove shared-hosting compatibility. Actual host
capabilities remain unverified. Local PHP 8.4.23 CLI includes PDO MySQL; that does
not establish the hosting runtime or connectivity to `blitz-auth`.

Before implementing a backend, inspect the actual provider/plan and verify:

| Evidence needed                                                                            | Decision affected                                       |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| PHP version, PDO MySQL, Composer/build upload, webroot and private secret storage          | Supported PHP implementation and packaging              |
| Static HTML/assets, rewrite support, subdirectory/base path and cache configuration        | Static frontend plus same-origin PHP API                |
| MySQL version, connection limits/TLS, transactions, migrations, backups and restore access | Schema features, connections and migration strategy     |
| URL rewrites, TLS/subdomains, cookie origin and CORS                                       | Frontend hosting and session/API topology               |
| Signed webhook reachability, cron/jobs, SMTP/API egress                                    | Checkout, activation, invitations and renewal lifecycle |

Preserve the React components, TanStack file router and public URLs. The proposed
production package contains prerendered public HTML, a static application shell and
compiled assets, alongside a same-origin PHP `/api/v1` front controller. Do not upload
the current worker and expect PHP to execute it. Static export configuration and
HTTP fallback behavior are implemented and locally checked in Phase 2A; see
[the readiness report](shared-hosting-frontend-readiness.md). Apache rules and
browser execution still require validation. The existing Cloudflare build remains
unchanged; neither artifact proves PHP/database integration.

See [the PHP backend plan](php-mysql-backend-plan.md) for private configuration,
request handling, security, directory layout, hosting values and deployment checks.
See [the safe MySQL migration plan](mysql-migration-plan.md) for the proposed tables,
ownership constraints and non-destructive initialization procedure.

Backend Phase 2 needs approval after this contract, hosting evidence and migration design
are reviewed. No PHP API, authentication, SQL execution or tables are implemented here.

## Correction file inventory

### PHP/MySQL architecture lock verification — 2026-10-14

This documentation-only update changes `README.md`, this document,
`docs/task-manager-foundation.md`, and adds `docs/php-mysql-backend-plan.md` and
`docs/mysql-migration-plan.md`. Existing Phase 1 working-tree changes are retained.
No frontend/runtime configuration, PHP source or SQL migration is added in this step.

| Non-destructive check                             | Actual result                                                                                           |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                               | Passed                                                                                                  |
| `npm test`                                        | Passed all 10 navigation-policy tests; not backend authorization tests                                  |
| `npm run build`                                   | Passed; still the Cloudflare-module artifact, not a static PHP-host package                             |
| `npm run test:routes` against local built preview | Passed 40 public routes, 19 foundation/legacy routes and 5 not-found checks                             |
| Prettier check of the five changed Markdown files | Passed                                                                                                  |
| `npm run lint`                                    | Failed: 913 errors and 7 warnings in existing source/configuration; no source files edited in this step |
| Local PHP version and extension checks            | PHP 8.4.23 CLI, PDO and pdo_mysql available locally; hosting runtime unverified                         |

Build reports existing toolchain notices for npm's `min-release-age` configuration
and Vite's native tsconfig-path support. No database connection, PHP integration
test, schema execution, commit or deployment was performed. Remote table contents,
hosting credentials and host capabilities remain unverified. Review is required
before Phase 2; frontend build/HTTP success is not evidence of authentication or
MySQL integration.

### Earlier multi-product UI correction inventory

- Platform UI: `src/components/platform/AccountMenu.tsx`, `AuthLayout.tsx`,
  `AuthPages.tsx`, `PortalPage.tsx` in that directory. Auth components moved from
  `src/components/task-manager/`.
- Product shell/shared states: `src/components/task-manager/AppShell.tsx`,
  `PageStates.tsx`, `SetupPage.tsx`.
- Navigation/policy/catalog: `src/lib/routes.ts`, `src/lib/route-access.ts`,
  `src/lib/product-catalog.ts`.
- Account route imports/metadata: `src/routes/_auth.tsx`,
  `_auth.login.tsx`, `_auth.forgot-password.tsx`, `_auth.reset-password.tsx`,
  `_auth.auth.complete.tsx` in that directory.
- Portal/chatbot entries: `src/routes/portal.tsx`,
  `src/routes/app.whatsapp-ai-chatbot.tsx`.
- Task Manager canonical routes: `src/routes/app.task-manager.tsx`,
  `app.task-manager.setup.tsx`, `app.task-manager._business.tsx`,
  `app.task-manager._business.index.tsx`, `app.task-manager._business.projects.tsx`,
  `app.task-manager._business.tasks.tsx`, `app.task-manager._business.reports.tsx`,
  `app.task-manager._business.settings.tsx` in that directory. These replace the
  old `app._business` route files and relocate owner setup.
- Parent/legacy aliases/admin: `src/routes/app.tsx`, `app.index.tsx`,
  `app.setup.tsx`, `app.projects.tsx`, `app.tasks.tsx`, `app.reports.tsx`,
  `app.settings.tsx`, `admin.tsx` in that directory.
- Generated route tree: `src/routeTree.gen.ts` (generated by the build).
- Tests: `tests/product-access.test.ts` replaces `tests/route-access.test.ts`;
  `scripts/smoke-routes.mjs` covers canonical routes and legacy redirects.
- Documentation: `README.md`, `src/routes/README.md`,
  `docs/task-manager-foundation.md`, `docs/platform-architecture.md`.

Public route/page content, responsive public navigation, dependency manifests,
lockfiles and deployment configuration were not edited in this correction.
