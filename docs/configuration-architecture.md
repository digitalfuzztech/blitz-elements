# Portable configuration architecture ? final local handover

Verified on Windows on 24 December 2026. This is an architecture cleanup of the
existing platform; it does not introduce another product phase.

## Completed local state

Repository-root `.env` now selects `blitzfinallocaldb` using a password-protected
account granted privileges only on that database. A fresh encryption key was
created specifically for this fresh database. Existing Hostinger SMTP credentials
were transferred privately, without logging their values. The original database,
its credentials, encryption key, identities and application records were preserved.

The fresh database was initialized exclusively through `npm run db:migrate` and
`npm run db:seed`. All 19 migrations and their checksums match the released source.
Seed created two pending administrator invitations and two explicitly development
purchase plans. It created no customer identities, businesses, purchases, payments
or entitlements. Both invitations have recorded SMTP acceptance. Actual mailbox
receipt and personal administrator activation remain owner checks.

`.env` is ignored by Git and was not tracked. Previous private configuration,
original fingerprints and repair evidence are archived outside the repository in
`~/.blitz-archive/portable-1798023398381`. Those archives are not read during normal
startup. The active private file has restricted owner access. The old database's
key was not changed; it is different from the new database's key.

## Configuration and command architecture

- `src/backend/environment.mjs` and its declaration provide one bootstrap shared
  by the API, CLI, supervised worker, development launcher and packaged startup.
  Injected process variables override root `.env`; loading occurs once per process.
  Injected `APP_ENV=production` skips dotenv entirely. No ordinary external owner
  profile, environment-file selector or Windows path fallback remains.
- `src/backend/config.ts` validates mode, origin, database identity, aliases, key,
  security lifetimes, checkout provider and mail configuration. Development binds
  to loopback. Database names, ports and operating systems are configuration, not
  checkout/authentication/provisioning eligibility. Empty passwords require an
  explicit development-only loopback exception; the configured account has a password.
- `database.ts` verifies the selected database identity. Migration connection
  locking, recorded checksums, ordering, incompatible/partial-history rejection
  and rerun safety remain. No migration runs during application startup. Released
  SQL files 001?019 were not edited. Production migration/seed writes require the
  configured target, backup confirmation and explicit production approval.
- `seeding.ts` serializes seed execution, verifies migrated catalogue/permission
  definitions, uses the existing secure administrator invitation mechanism and
  reuses existing identities and plans. Reruns preserve credentials, roles, MFA,
  recovery credentials and sessions. New administrators establish their own
  permanent passwords and enroll mandatory MFA. No hardcoded password is supplied.
- Checkout is controlled by `CHECKOUT_ENABLED` and `PAYMENT_PROVIDER`. Mock checkout
  is available only outside production. Production rejects mock settlement and
  fails closed until a real charging integration is released. Existing product
  release gates remain enforced; development plans do not finish product modules.
- `MAIL_TRANSPORT=smtp` sends legitimate transactional mail to any valid intended
  recipient. Recipient authorization files, finite recipient lists and the old
  Phase 3 SMTP authorization flags are unnecessary. `spool` captures privately
  outside the repository without claiming external delivery. Tests prohibit SMTP.
  Encrypted queueing, leases, exclusive delivery locking, expiry, bounded retries,
  rate limits, idempotency and accepted-recipient validation remain enforced.
- `MAIL_QUEUE_ENABLED=1` starts the supervised worker independently of checkout.
  The application and worker consume the same environment and configured database.
  Windows retains Job Object containment. Other platforms use foreground ownership
  and IPC-disconnection shutdown; Windows is not an application eligibility rule.
- Vite and the framework dotenv hook do not import server `.env`. Automatic client
  environment prefixes are disabled. `PUBLIC_SITE_URL` is the sole approved public
  prefix; unsupported `PUBLIC_*` and `VITE_*` settings fail closed. No server
  environment snapshot is exposed. Packaging scans for private files and actual
  configured secret values.

The single sanitized settings reference is [`.env.example`](../.env.example).
Redundant backend/production example files were removed. Historical preservation
and audit operators retain original targets only as safeguards; they are not
ordinary runtime, migration or seed dependencies.

| Standard command       | Result                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------- |
| `npm run dev`          | Validates configuration/schema, starts one loopback application and supervised queue worker |
| `npm run db:check`     | Checks configured connection and database identity                                          |
| `npm run db:status`    | Reports applied/pending/checksum/partial migration states                                   |
| `npm run db:migrate`   | Applies pending migrations under a lock; safe to rerun                                      |
| `npm run db:seed`      | Idempotently verifies catalogue and provisions secure admin invitations/development plans   |
| `npm run mail:process` | Processes one bounded queue batch with the same configuration                               |
| `npm run build`        | Builds/packages native Node artifact and scans for secrets                                  |
| `npm start`            | Validates configuration and serves the packaged application                                 |

Production continues to support securely injected VPS service settings and
explicit private worker scheduling. Nothing was deployed or changed on the VPS.

## Authorized MariaDB repair and preservation

The local server initially hung before its connection greeting. Only the verified
XAMPP MariaDB process was stopped under the owner's explicit offline-repair
permission. A complete cold copy was made before repair:

`~/.blitz-archive/cold-mariadb-20261224-112715`

It contains 5,327 files totaling 398,826,461 bytes; every copied file's SHA-256
matched its cold source. A private manifest and original files remain archived.
No application or InnoDB table was reset, deleted, replaced or repaired.

Repairs were limited to `mysql.db`, `mysql.tables_priv` and `mysql.procs_priv`.
An initial `db` recovery returning zero records was rejected and the originals
were restored immediately. The corrupt `db.MAD` contained server-log text; a
pre-existing native `.BAK` preserved in the cold backup recovered all three grant
records in a private working directory. The two other tables retained their
original zero-row counts. Repaired working copies passed checks before installation.
Only those three tables' data/index pairs were installed. Their required online
UUID adoption/repair and subsequent checks passed. Original non-target files,
including application/InnoDB files and global authentication records, matched
before restart. Existing identities and password records were not reset.

After connectivity was restored, scoped account creation and grants succeeded
through ordinary SQL. The original application database was compared again after
all acceptance work: **82 tables, exact row counts/digests and table definitions;
zero changes**. The final private result is `final-preservation-result.json` in
the configuration archive. All existing application records, including credentials,
MFA, sessions, subscriptions and entitlements, are covered by this comparison.

A separate pre-existing `mysql.proxies_priv` metadata/CRC condition was detected.
It was left untouched because it is outside the three-table repair authorization.
It prevents a blanket `FLUSH PRIVILEGES`; no such flush is needed after normal
`CREATE USER`/`GRANT`. Database account creation, scoped authentication, migrations,
application operations and SMTP-backed development all passed. This remaining
system-table maintenance issue is not reported as repaired or silently broadened
into an additional repair. Keep the cold backup for any separately scoped maintenance.

## Verification results

All automated database fixtures used password-protected accounts scoped to isolated
capture-only schemas. Neither live SMTP credentials nor the original database were
inherited by tests. Two differently named fresh schemas were initialized by changing
root `.env` only, then restoring the primary private file in a `finally` block:
`blitz_portable_alpha_test` and `blitz_portable_beta_test`. Each passed clean install,
19-checksum verification, schema checks and exact migration/seed rerun snapshots.
Test fixtures and private captured credentials are outside public artifacts.

| Verification                                                   | Result                                                                                                                                                              |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fresh primary initialization and standard command reruns       | Passed; 19 migrations, two admin invitations, two dev plans, no fake commerce records                                                                               |
| Two arbitrary isolated database names                          | Passed clean install and exact idempotency; 81 application tables, 146 indexes, 134 foreign keys and 38 CHECK constraints                                           |
| Database foundation                                            | Passed history/checksum/partial-state rejection, locking/concurrency, rollback and cross-schema protections                                                         |
| Native identity, completed services, task and platform domains | Passed activation, password recovery, contact assurance, invitation, tenant, feature/entitlement and service checks                                                 |
| Checkout real-database domain suite                            | 20 behavioral groups passed, including new/existing identity safety, business allocation, payment idempotency and queue retries                                     |
| Integrated testing/complimentary/recovery domain suite         | 19 groups passed; fresh MFA, scoped testing, grant expiry/revocation, audits, assisted recovery and no false revenue                                                |
| Seeded administrator acceptance                                | Both roles passed normal invitation activation, permanent password, MFA enrollment and recovery-code issuance; seed rerun preserved active credentials/MFA/sessions |
| Packaged session authority                                     | Passed role/version invalidation, suspension, revocation, absolute/idle expiry and fresh password/MFA login                                                         |
| Packaged authentication browser variants                       | Internal/Products Admin, enrollment, trusted devices, single-use recovery, remember-me and native dashboard views passed                                            |
| Browser recovery/activation forms                              | Passed real API, encrypted tokens, expiry/replay rejection, persisted passwords and preserved MFA                                                                   |
| Checkout/customer browser journeys                             | Passed verification, temporary password/reissue, permanent password, MFA, business setup, restart/subsequent login and eight responsive widths                      |
| Integrated Product Testing/Add Customer browser journeys       | Passed multiple contexts, ordinary complimentary onboarding, back navigation and role/tenant denials; capture only                                                  |
| Queue failure/retry/concurrent workers                         | Passed encrypted retry persistence, overlapping capture workers, single receipt and expired-payload cleanup                                                         |
| Packaged operators outside repository working directory        | Passed migration status/rerun, secure invitation create/reuse/resend/revoke and capture delivery                                                                    |
| Ordinary development mail                                      | Both real seeded invitations have SMTP acceptance receipts; worker also verified with checkout disabled                                                             |
| Windows process lifecycle                                      | Three Ctrl+C cycles, real terminal closure, forced supervisor and forced npm-owner termination passed; owned application/worker stopped and port 3001 released      |
| Standard packaged startup                                      | Actual `npm start` passed 40 public routes, 19 application routes and five not-found checks with root configuration                                                 |
| Duplicate-start protection                                     | Passed occupied-port refusal and clean owned shutdown; no PHP server started                                                                                        |
| Unit/security/config tests                                     | 51 passed, zero failed                                                                                                                                              |
| Frontend/backend TypeScript                                    | Passed, including new configuration/seed/worker/verification scripts                                                                                                |
| ESLint                                                         | Zero errors; seven existing React-refresh warnings                                                                                                                  |
| Runtime/full dependency audits                                 | Zero reported vulnerabilities                                                                                                                                       |
| Node 22 production build and secret scan                       | Passed; 346 artifact text/code files scanned, no configured secret values/private environment files                                                                 |
| Packaged public/portfolio and responsive regression            | Public/portfolio routes, print, PDF, metadata, not-found handling, keyboard/focus/reduced motion and responsive checks passed                                       |
| Reverse proxy                                                  | Real certificate-verified TCP/TLS, strict origin and forwarding-spoof rejection passed; Windows pipe cannot establish Unix trust                                    |
| Original database preservation                                 | 82 exact table/data fingerprints matched; no changes                                                                                                                |

Actual operating-system execution was on **Windows**. Portable policy/configuration
checks cover platform independence, but actual macOS/Linux execution and Linux
positive Unix-socket trust were not performed. Legacy PHP/shared-hosting suites
are historical and are not claimed as current native-runtime acceptance.

Screenshots were refreshed by the browser suites with fictional isolated fixtures:
[checkout/onboarding screenshots](platform-foundation/phase-03/screenshots/) and
[Product Testing/Add Customer screenshots](platform-foundation/phase-03/phase35-screenshots/).
Screenshots contain no authenticator secrets, recovery codes or live passwords.

## Owner acceptance and ordinary operation

Start MariaDB, open the project and run `npm run dev`. Open
`http://localhost:3001`. No manual environment switch or owner profile is required.
Use `npm run db:check` / `db:status` for sanitized diagnostics. Changing computers
or database names requires configuration and appropriate database grants, not edits
to application source. Preserve each existing database's encryption key.

Check the actual mailboxes for `admin@blitzelement.com` and
`products@blitzelement.com`, including Spam/Junk. Both pending invitations were
accepted by `smtp.hostinger.com:465` using SSL, authenticated as the existing
products mailbox and sent visibly from `registration@blitzelement.com`. SMTP
acceptance does not prove inbox placement. Receipt timestamps were 2026-12-24
05:55:17 UTC and 06:00:18 UTC; the second completed its retry after an intentional
shutdown test. The owner must follow each secure
invitation, choose a permanent password, enroll an authenticator and save recovery
codes privately. Primary personal credentials/MFA were deliberately not entered
or reset by automation; analogous journeys passed in isolated data.

For a completed development checkout, use **Request delivery again**, or the
private operator described in [the development guide](local-development.md):
`node --import tsx scripts/resend-checkout-mail.ts --checkout=COMPLETED_REFERENCE --resend`.
No new payment or entitlement is created. Activated identities receive confirmation,
not replacement temporary credentials. SMTP mode needs no recipient approval.
Spool messages remain private captures and are identified truthfully.

All application/mail processes started for verification were stopped; MariaDB
remains running. No commit, push, production access, deployment or new product-module
implementation occurred. See [production requirements](hostinger-production-deployment.md)
for future separately authorized deployment, least-privilege runtime grants,
backups/key custody, HTTPS/proxy trust, real payment integration and worker scheduling.

## Implementation inventory

Primary configuration: `.env.example`, `src/backend/environment.mjs`, declaration,
`config.ts`, `development-policy.ts`, `database.ts`, `vite.config.ts`, `scripts/vite-config.ts`.

Initialization/operator/runtime: `src/backend/seeding.ts`, `scripts/database.ts`,
`dev-node.mjs`, `dev-server.mjs`, `native-dev-preflight.ts`, `start-native.ps1`,
`start.mjs`, `native-environment.mjs`, `backend.ts`, `mail-worker.ts`, `mail.mjs`,
`package-native-runtime.mjs`, `verify-build-secrets.mjs`, `package.json`, `.gitignore`.

Application policy: `api.server.ts`, `checkout-provider.ts`, `purchase-onboarding.ts`,
`provisioning.ts`, `phase3-mail-policy.ts`, `mail.ts`, `phase34.ts`,
`protected-recovery.ts`, `src/server.ts`, `PurchasePages.tsx`.

Acceptance updates: configuration/security tests under `tests/`, native/domain/browser
and lifecycle scripts, `migration-test-config.ts`, `verify-portable-database.ts`,
`test-seeded-administrators.ts`, `test-packaged-operators.ts`, `tsconfig.backend.json`.
Historical audit scripts use a segregated historical recipient parser only; obsolete
ordinary SMTP authorization and one-off live-delivery scripts were removed.

Documentation: README, local development guide, this report, production compatibility
notes and historical-guide supersession notices. Historical SQL/audit evidence remains
intact. Full changed-file inventory is available through `git diff --name-only` and
`git ls-files --others --exclude-standard`; private `.env` and archives are excluded.
