# Existing system audit

Audited 2026-12-17. **Partial implementation; not production ready.** No deployment, push, production DB connection, migration application or fixture insertion performed.

## Working tree and architecture

Started on `production-deploy`, with extensive pre-existing modified/untracked files (including migration 003, feature catalogue and local setup). Created `foundation/security-audit` without discarding those changes. Remotes: origin is development repository; production points to original connected repository. No history rewriting.

React 19, TypeScript, Tailwind and TanStack Start routes use a separate PHP 8.2+ API. PHP bootstrap loads Config, PDO Database, filesystem Session and service classes. PHPMailer is the sole Composer package dependency. No TOTP library or MFA implementation exists. Root `.env` is not parsed by PHP. Its secrets were not printed or copied. PHP uses BLITZ_CONFIG_FILE or ignored backend/config/private.php plus explicit process variables.

## Login trace and findings

`_auth.login.tsx` -> AuthPages -> useAccount/getSession -> same-origin `/api/v1/auth/session`. API availability enables the connected form; otherwise it deliberately disables credential submission. api.ts obtains CSRF then posts `/auth/login` (or `/auth/staff-login`). Application validates configuration, creates Session, checks exact Origin and CSRF, then Identity validates email, throttles, queries be_users using prepared SQL, verifies password and active/verified status. Staff login additionally queries be_platform_administrators. Session rotates ID and CSRF; form redirects to /portal or /admin using fixed destinations. Identity::user reloads status/session_version on protected requests.

**Current local failure:** no frontend or PHP listeners were running, although MariaDB was listening. Started both using the existing private runtime without executing setup/seeding. Browser login now succeeds against the actual DB. Historical document 24a identifies earlier configuration mismatch (root env is not PHP configuration) and an overly broad `/api` proxy catching api-config.js. Current Vite already contains the precise `^/api(?:/|$)` fix. These historical causes are not newly reproduced bugs. Production login failure cannot be assigned the same cause without production diagnostics; no production inspection or change was performed.

## Database inspected read-only

Database identity validated by existing Windows development boundary: loopback XAMPP MariaDB 10.4.32, blitz_dev_test, expected base/data paths and account. Inventory queries found 74 active users, 19 administrator rows, 37 businesses; memberships grouped as 37 active member, 18 disabled member, 18 active viewer. Owner authority is represented separately by owner_membership_id. Three completed migrations: 001_platform, 002_task_manager, 003_product_features. This is persistent development data, not a fresh fixture DB. Existing mysql.php fixtures must not run here. No destructive statements or user/grant operations were issued.

## Reusable controls

Prepared PDO statements with native prepares; transaction helper; strict-mode host-only HttpOnly SameSite=Lax sessions, production Secure/HTTPS enforcement; CSRF token plus exact Origin; session regeneration; idle/absolute timeouts; DB session version revocation; one-way bcrypt through PASSWORD_DEFAULT; random hashed expiring token records with transactional consumption; private spool transport; sanitized API errors; no-store JSON responses; scope-aware product queries and composite foreign keys; test isolation guards; separate shared-hosting packaging.

## Security and model gaps

- Users.email combines login and contact identity; only email-form input accepted. No synthetic login reservation model.
- Single platform administrator flag; no Internal/Products Admin separation. Frontend staff checkbox selects a context but backend does verify administrator membership.
- Memberships and ownership are product scoped. No centralized business membership/namespace, immutable Main Owner model or six roles.
- No MFA, recovery codes, database session/device registry, recent MFA assurance or independent investigative approval.
- No departments, reporting graph, checkbox permission engine, notifications or full change request workflow.
- Audit table is minimal, mutable by DB writer, lacks actor authority, correlation/reason/result and independent tamper protection.
- Existing global IP login limits and combined IP/email limits do not implement full per-account protection across IPs. Password length is capped at bcrypt's 72 bytes.
- Existing public registration, owner-transfer and purchasable/product APIs conflict with foundation-only requirements. Added HTTP release boundary and removed Create account control. ProductCatalogue now reports planned/nonoperational/nonpurchasable and returns no plans. Legacy product code/data retained, not extended.
- Internal legacy services/CLI still exist; HTTP containment is not a substitute for refactoring their authorization. Do not expose these services through new entry points.
- No investigation/evidence implementation exists. It remains unavailable, with no bypass added.

## Infrastructure

Private runtime exists outside repository under LocalAppData/BlitzElements/local-runtime. Local spool captures mail; production SMTP delivery, least privilege DB account, restore procedure, protected audit destination and lawful-access operational policies are unverified deployment blockers. Shared-hosting build exists but production web-server/secrets/storage configuration has not been inspected remotely. No real email or payments sent.

## Migration strategy and phase gate

Do not edit applied migration bytes. Add forward-only migrations after inventory/backups: contact/login reservations; centralized businesses/ownership/memberships; scoped roles/grants/restrictions; MFA and DB sessions; invitation onboarding; departments/reporting; notifications/audit; investigation approvals/evidence. Backfill legacy identity and owner relationships with explicit reconciliation; never infer new platform roles from emails. Stage compatibility before removing product-scoped links. New isolated least-privilege test schema is required for fixture/concurrency acceptance, rather than resetting persistent blitz_dev_test.

Phase 0 audit and containment completed to the extent described. Phase 1 six-role authentication is incomplete. Later security-critical phases have not passed their prerequisites.
