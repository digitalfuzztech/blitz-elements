# Backend migration verification

## Reverse-proxy correction — 2026-12-19

The focused [Hostinger proxy runbook](hostinger-reverse-proxy-security.md)
supersedes the older TCP-only deployment guidance. Node 22 production artifact
tests verify raw IncomingMessage retention, exact-peer TCP forwarding, genuine
TLS, spoofed URL/header rejection, protocol/host validation, verified client-IP
requirements and rejection of an actual unverified Windows pipe. Linux socket
proof is implemented but its positive integration branch cannot run on this
Windows workstation (no installed WSL/Docker). Hostinger must confirm actual
listener metadata, socket/ACL/group isolation and header overwrite on all ingress
before enabling Unix mode. Production behavior has not been verified or deployed.

Current focused results: 32/32 TypeScript tests, both strict typechecks, lint with
zero errors/seven existing warnings, full/runtime npm audit with zero findings,
224 PHP reference checks (no database/provider access), Node 22 build, production transport probes, and database-backed Chromium flows
through a real controlled TLS proxy. Products-admin tests include activation,
recovery/reset/contact verification, MFA, dashboard reads/writes, role boundaries,
CSRF/logout, 49 public/portfolio routes, print/PDF/assets and two screen widths.
Internal-admin tests include dashboard/security pages, products-role denials,
remember-me, trusted-device lower assurance and fresh-MFA enforcement. Distinct
real TLS socket clients have separate persistent rate-limit buckets, with no
unknown-client bucket. Fixtures are confined to `blitz_typescript_migration_test`;
no schema, owner/production account, encryption, dependency or UI changes.
The existing session-authority artifact regression also passes for role/version,
account/member/business suspension, expiry, revocation and single-use MFA.
See the focused runbook for remaining host verification and reproduction commands.
Final process audit for this correction: zero application/test/worker processes
and zero listeners on 3001/3197/3198; a connection to localhost:3001 is refused.
The verified development session was stopped through its existing owner/Job
Object supervision; stale session metadata was removed. MariaDB remains running.
No commit, push or deployment occurred.

The approved controlled local cutover is complete: owner migrations 013/014 passed full private backup/restore and preservation checks, and npm run dev now starts native Node with Windows Job Object supervision. Production readiness/deployment remain unapproved. Actual owner password/MFA login is left for manual verification.

See [controlled local cutover evidence](local-native-cutover-verification.md) for the backup location, restored database, 519 preserved records, process lifecycle results, configuration correction and handover. No production changes, commits or pushes occurred.

Final handover process audit: zero application listeners/processes/supervisors, including localhost:3001 and QA/PHP ports. XAMPP MariaDB remains running. The next application start belongs to the user's manual npm run dev verification.

## Actual results

| Check | Result |
|---|---|
| Baseline | 14 frontend tests; 220 PHP checks |
| Earlier native checkpoint | 16 TypeScript tests |
| Migration-checkpoint npm test | 25 passed, zero failed; proxy follow-up above: 32 passed |
| PHP reference | 224 passed, no database/provider connections |
| npm ci | Passed; 527 packages audited, zero findings |
| Full/runtime npm audit | Zero reported vulnerabilities |
| Both strict typechecks | Passed |
| Lint | Zero errors; seven existing warnings |
| Build | Actual Node Nitro artifact, verified under Node 22 without PHP HTTP server |
| Migrations/schema | All 14; PHP checksums, rerun, locking and partial rejection; 63 declared tables/columns, 114 indexes, 98 FK relationships, 26 CHECK constraints and trigger presence |
| Isolation/transactions | Exact test identity; owner/production/remote rejection, cross-schema firewall, rollback and concurrency |
| Credential compatibility | PHP Argon2id/bcrypt and deterministic byte-identical secretbox |
| Authentication | Real anonymous JSON/CSRF, login/logout, MFA enrollment/challenge, recovery codes and replay rejection |
| Remember/trust | Persistent cookie policy, rotation/expiry/removal, administrator controls, lower assurance and fresh-factor enforcement |
| Session authority | Role/permission/version changes, account/member/business suspension, absolute/idle expiry and revocation invalidate sessions |
| Account security | Password change, recovery regeneration, MFA reset, inventory, reauthentication, revoke-others and existing security page |
| Identity browser | Activation/recovery/reset/contact forms, encrypted queue tokens, persisted password, preserved MFA, replay/expiry rejection |
| Pending-owner activation | Notifies issuer without completing onboarding |
| Administration | Existing views; role denials; subscriber/business detail/status/session operations, invitations, catalogue visibility, profile, notifications and audit |
| Products | Published/draft/subset/foreign-plan snapshots, full feature maps, inactive grants, quota states/conflicts and release denial |
| Task domain | Real SQL CRUD/comments/filter/membership/hierarchy/dependency concurrency, private attachments and tenant denial |
| Legacy Platform domain | Real SQL setup allocation concurrency, settings, invitations/failed delivery, acceptance/replay, member roles, ownership transfer and administrator review/audit; public dispatch remains blocked |
| Payments | Same-order idempotency, refund replay denial and concurrent distinct renewal terms |
| Mail | Exact PHP templates, controlled SMTP construction, overlapping-worker exclusion, retries/attempt history/expiry/payload cleanup |
| Frontend | 49 public/portfolio paths plus print/PDF, metadata/H1, 404, two responsive widths and same-origin assets |
| Native launcher | Default npm run dev; fixed 3001, conflict rejection, three genuine Ctrl+C cycles, ConPTY terminal closure and forced owner/supervisor termination |
| Operator tools | Node 22 CLI planning; private external-file authorization/validation tests |

No live SMTP/provider calls were made. Controlled SMTP tests do not prove Hostinger delivery. Existing administrator credentials were not copied. New COUNT assertions initially expected numbers instead of mysql2 BIGINT strings; corrected tests passed. A dashboard tuple typing error was also fixed and rechecked.

## PHP coverage mapping

| PHP family | Native equivalent and limits |
|---|---|
| run.php | Retained 224 checks plus native transport/config/validation/cookies/proxy/provider/operator units |
| foundation-migrations.php, schema-regressions.php | test-database-foundation.ts + verify-native-schema.ts; declared columns/indexes/FKs/CHECK expressions verified, remote MySQL pending |
| foundation.php, foundation-negative.php | Identity SQL, artifact browser and session-authority suites |
| foundation-concurrency.php and workers | Allocation collisions, migration locks, queue exclusion, payment concurrency |
| phase2.php, phase2-more.php | Completed-services and products browser suites; exhaustive per-operation negatives/concurrency pending |
| phase21.php, phase21-factor.php, trust-negative.php/worker | SQL/browser trust, fresh factors and invalidation; exhaustive device races pending |
| feature-regressions.php | test-entitlement-matrix.ts snapshots/features/quotas under current release policy |
| renewal-regressions.php/worker | Same-order and distinct-renewal concurrent SQL |
| platform-regressions.php | test-platform-domain.ts and test-task-domain.ts, including legacy mutations with real authority below the preserved launch gate |
| environment.php, environment-mail.php | Config/isolation/operator guards and controlled SMTP; full transport fault matrix pending |

Historical PHP tests expecting Task Manager purchase/execution predate today's fail-closed ProductCatalog/FoundationBoundary. Those current implementations govern parity. Legacy integration scripts also select other databases and were not run against unauthorized targets.

## Reproduce

    $env:BLITZ_TEST_CONFIG_FILE = Join-Path $env:LOCALAPPDATA 'BlitzElements/typescript-migration/test.json'
    $env:BLITZ_MIGRATION_TEST_AUTHORIZED = '1'
    npm run test:native:database
    npm run test:native:identity
    npm run test:native:services
    npm run test:native:tasks
    npm run test:native:platform
    npm run test:native:authority
    npm run test:native:lifecycle

After npm run build, run artifact variants sequentially:

    npm exec --yes --package=node@22 -- node --import tsx scripts/test-auth-artifact.ts --identity --products
    npm exec --yes --package=node@22 -- node --import tsx scripts/test-auth-artifact.ts --trusted --remember --public --peer
    npm exec --yes --package=node@22 -- node --import tsx scripts/test-auth-artifact.ts --enrollment --remember
    npm exec --yes --package=node@22 -- node --import tsx scripts/test-auth-artifact.ts --recovery
    npm exec --yes --package=node@22 -- node --import tsx scripts/test-auth-artifact.ts --development
    npm exec --yes --package=node@22 -- node --import tsx scripts/test-session-authority.ts

Synthetic rows are confined to blitz_typescript_migration_test; entitlement matrix rows roll back. No owner fixtures or copied passwords are used.

## Remaining acceptance

The approved transition applied 013/014 after matching 001–012 and verifying a complete restored backup. Both administrators retain distinct active roles, Argon2id passwords, MFA, recovery records and local_operator assurance. Actual existing credential login remains manual.

- Complete final review of per-operation negative/concurrency coverage; broad service-family coverage passes, but no exhaustive input-space claim is made.
- Review obscure MIME differences and persistent private upload configuration.
- Verify actual Hostinger MySQL, proxy allowlist, cron/account paths, SSH and authorized SMTP delivery.
- Automated Windows Ctrl+C/ConPTY closure/forced-owner tests pass; the user will verify the owning PhpStorm terminal manually.
- Complete final visual/animation/redirect/SEO review; automated checks are not pixel equivalence.
- Verify existing owner sign-in/MFA manually without resetting credentials. The authorized migrations and default native startup switch are complete.
- Obtain separate push/deploy/production-write approval. No production operations occurred.

## Files and rollback

No files removed; PHP source retained. Preserve b48e10f, both remotes, original SQL/key/private configuration and tested backup. Roll back application code without destructive SQL; pause workers and preserve jobs. Reverting the old Hostinger Node build restores public pages but cannot restore PHP authentication on that Node host.

Manifest of tracked modifications and untracked non-ignored files follows.

- .env.example
- .env.production.example
- backend/migrations/013_node_browser_sessions.sql
- backend/migrations/014_native_session_authority.sql
- docs/admin-provisioning-guide.md
- docs/backend-migration-audit.md
- docs/backend-migration-coverage.md
- docs/backend-migration-verification.md
- docs/database-migration-guide.md
- docs/hostinger-production-deployment.md
- docs/local-development.md
- docs/local-native-cutover-verification.md
- docs/typescript-backend-architecture.md
- package-lock.json
- package.json
- public/downloads/Blitz-Elements-Company-Portfolio.pdf
- scripts/audit-backend.mjs
- scripts/backend.ts
- scripts/build-node.mjs
- scripts/cutover-owner-database.ts
- scripts/dev-node.mjs
- scripts/dev-server.mjs
- scripts/export-native-owner-environment.ts
- scripts/inspect-owner-database.ts
- scripts/mail.mjs
- scripts/migration-test-config.ts
- scripts/native-environment.d.mts
- scripts/native-environment.mjs
- scripts/operator.mjs
- scripts/restore-portfolio-pdf.mjs
- scripts/schema-check-expression.ts
- scripts/start-foundation.ps1
- scripts/start-native.ps1
- scripts/test-auth-artifact.ts
- scripts/test-completed-services.ts
- scripts/test-database-foundation.ts
- scripts/test-entitlement-matrix.ts
- scripts/test-identity-browser.ts
- scripts/test-identity-foundation.ts
- scripts/test-native-lifecycle.mjs
- scripts/test-native-windows-lifecycle.py
- scripts/test-node-artifact.mjs
- scripts/test-platform-domain.ts
- scripts/test-session-authority.ts
- scripts/test-task-domain.ts
- scripts/verify-native-schema.ts
- scripts/verify-owner-preservation.ts
- scripts/vite-config.ts
- scripts/windows-dev-session.cs
- src/backend/account.ts
- src/backend/admin-common.ts
- src/backend/admin-reads.ts
- src/backend/admin-writes.ts
- src/backend/administration.ts
- src/backend/api.server.ts
- src/backend/authority.ts
- src/backend/config.ts
- src/backend/cookies.ts
- src/backend/crypto.ts
- src/backend/database.ts
- src/backend/domain-policy.ts
- src/backend/entitlements.ts
- src/backend/http.ts
- src/backend/identifiers.ts
- src/backend/identity.ts
- src/backend/integrations.ts
- src/backend/mail.ts
- src/backend/migrations.ts
- src/backend/payments.ts
- src/backend/platform.ts
- src/backend/products.ts
- src/backend/provisioning.ts
- src/backend/rate-limits.ts
- src/backend/request-security.ts
- src/backend/task-manager.ts
- src/backend/trusted-devices.ts
- src/backend/validation.ts
- src/routes/__root.tsx
- src/server.ts
- tests/backend-cookies.test.ts
- tests/backend-foundation.test.ts
- tests/backend-operator.test.ts
- tests/backend-schema.test.ts
- tests/backend-validation.test.ts
- tests/native-environment.test.ts
- tests/provider-foundations.test.ts
- tests/request-security.test.ts
- tsconfig.backend.json
- vite.config.ts
- vite.shared-hosting.config.ts
