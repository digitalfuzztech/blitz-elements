# Phase 3 implementation and verification — 20 December 2026

## Current Phase 3.4 checkpoint — 22 December 2026

The owner has now confirmed actual ordinary Forgot Password receipt containing
the correct reset link. That specific missing-email concern is closed. Earlier
withdrawal entries below remain historical and do not override this confirmation.
New assisted recovery/testing/workspace results and pending primary migration
approval are recorded in [Phase 3.4 verification](phase34/verification.md).
No broader manual acceptance is inferred.

## Controlled SMTP acceptance continuation

**Current checkpoint:** [Phase 3.2 preservation, consolidation and verification](phase-3.2.md).
The owner approved the local migration/transfer plan. Primary migrations 015/016
and preservation are complete; manual checkout, existing-password/MFA and
recovery acceptance remain pending. Historical isolated results below are not
substitutes for that confirmation.

### Withdrawn manual acceptance — ordinary-runtime failures

The earlier manual-success statement is withdrawn at the owner's request. Checkout,
existing-subscriber login and Forgot Password in ordinary `npm run dev` are **not
accepted**. An active identity in the isolated database is not evidence that the
primary development runtime can authenticate it. Isolated tests below are historical
verification of those specific environments, not proof of current manual functionality.
The [runtime comparison](runtime-consolidation/audit.md) and
[controlled data-preservation plan](runtime-consolidation/preservation-plan.md) supersede the earlier
profile-switching acceptance instructions. No password/MFA reset is authorized.

The lifecycle harness now verifies both the mail worker's membership in the owned
Windows Job Object and delivery of a non-secret private-capture probe by that worker.
The probe itself never delivers mail. Backend type checking and the existing 40
unit/security tests pass after this test hardening. The enhanced six-cycle run
has not been claimed as passed while the owner's listener remains active.

The new private existing-account mail test is receipt-gated and preserves current
password/MFA. It resends only a factual recorded security notice and requests a
normal recovery link; it never consumes the token or resets authentication.
No further real email was sent in this continuation without receipt confirmation.

Port 3001 was verified free before starting. The original six-cycle capture-profile
lifecycle test passed: three Ctrl+C cycles, terminal closure, supervisor termination
and npm-owner termination each stopped the owned tree and released the listener.
The harness now additionally checks the mail-worker PID belongs to the Windows
Job Object; the final run below must verify that explicit assertion as well.
Concurrent startup correctly refused occupied 3001 without killing the first app.

Real Hostinger SMTP accepted a checkout confirmation and a registration continuation
containing the verification link/Temporary Password, exclusively to the owner-approved
recipient. The actual address and mailbox credentials remain in private configuration.
The existing pending subscriber was reused; no account was deleted or reseeded.
**Inbox receipt and visible alias confirmation remain pending from the owner.**
The live driver pauses before consuming either token or credential. Subsequent
live replacement, permanent-password/MFA and recovery stages are not yet passed.
See [SMTP evidence and privacy](smtp-acceptance.md).

Newly corrected: shared recovery/security outbox jobs register isolated delivery
receipts, permanent-password establishment queues a confirmation transactionally,
and an append-only per-checkout mail audit relationship fixes receipt status for
returning pending identities. No migration beyond 016 was added. Production 001–014
paths retain their previous enqueue behavior; the new receipt path requires
the exact authorized isolated Phase 3 tuple, not merely a request flag.

Repeated checks in this continuation:

| Check                                    | Actual result                                                                                                                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Clean installation                       | `npm ci` under pinned Node 22.24.0/npm 10.9.9 passed; 525 packages installed, zero reported vulnerabilities                                                                                |
| Unit/security                            | 40 passed; exact 24-hour clock boundary, old credential denial and production boundary preserved                                                                                           |
| Real Phase 3 database suite              | 20 behavioral groups passed                                                                                                                                                                |
| Shared enqueue and capture worker        | Receipt creation, encrypted retry persistence, overlapping workers and expiry cleanup passed                                                                                               |
| Native identity/platform/tasks/services  | All four suites passed against the isolated database; execution routes remain closed                                                                                                       |
| Migration/schema foundation              | 16 checksums, 71 tables, 130 declared indexes, 114 FKs, 30 CHECKs; partial/checksum/lock/rollback/concurrency checks passed                                                                |
| Actual Node 22 artifact                  | Rebuilt successfully after corrections; private operators packaged without native password addons                                                                                          |
| Artifact purchase browser                | Complete purchase/verification/reissue/password/MFA/business/dashboard/logout flow passed, including country/dial controls, all eight widths and eight sanitized screenshots; capture only |
| Artifact private operators and authority | Packaged migration/invitation/mail tools and session authority suite passed                                                                                                                |
| Administrator and recovery browsers      | Products and internal admins, invitation/status writes, account recovery/contact, role isolation, trusted devices, Remember Me, fresh MFA and logout passed                                |
| Proxy boundary                           | Certificate-verified TLS and spoofing/host/client-metadata negatives passed; Linux Unix positive path remains unexecuted                                                                   |
| Public routes/portfolio                  | 49 public routes, projects, metadata, print/PDF, responsive layouts and portfolio animation checks passed                                                                                  |
| Type checking and lint                   | Frontend/backend checks passed; lint zero errors and seven existing refresh warnings                                                                                                       |
| Dependency audit                         | Zero findings after clean install; existing deprecation notices were not treated as a reason for unrelated breaking upgrades                                                               |

The queue contention regression initially saw the legitimate live worker hold the
global lock. The controlled capture test now retries only acquisition with a bounded
five-second wait rather than treating lock refusal as a delivery attempt. Its fixture
still gets exactly one success. No real SMTP call was made by regression fixtures.

The compatibility review and future approval procedure are in
[the VPS deployment handover](vps-deployment-handover.md). This is the owner's
current Ubuntu/Nginx/Cloudflare/systemd infrastructure, not historical shared hosting.
Only source/docs/local tests were changed. No production connection, infrastructure
change, owner-database write, commit, merge, push, deployment or Phase 4 work occurred.

## Previous Phase 3.1 checkpoint

## Phase 3.1 refinement results

The results below this section are the earlier Phase 3 checkpoint. The current
flow and mail configuration are documented in [Phase 3.1](phase-3.1.md) and the
[current manual guide](manual-testing-phase31.md).

| Check executed for Phase 3.1                  | Actual result                                                                                                                                                                                   |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit/security tests                           | 40 passed, zero failures, including international E.164 metadata, exact live-mail allowlist, 24-hour controlled-clock expiry and stable business niches                                         |
| Isolated Phase 3 domain suite                 | 20 behavioral groups passed, including concurrent credential replacement, cooldown, verification preservation, fixed subscription expiry, tampering, role protection and transaction rollback   |
| Real database migration/schema suite          | 16 checksums and rerun/partial/checksum/locking checks passed; 71 tables, 130 declared indexes, 114 foreign keys, 30 CHECK constraints; rollback/eight concurrent operations passed             |
| New capture-worker integration                | Retry retains encrypted payload; two concurrent workers produce one acceptance receipt; expired payload cleanup passed; no SMTP used                                                            |
| Native completed-services suite               | Passed including PHP template compatibility, controlled SMTP constructor, password changes, trusted devices, provisioning, tenant entitlements, renewal/payment concurrency and queue exclusion |
| Native session-authority artifact suite       | Passed revocation, role/version changes, suspension, membership/business authority, expiry and single-use MFA                                                                                   |
| Products administrator artifact/browser       | Passed real PHP-compatible password/MFA login, administrative reads/writes, invitations, suspension/restoration, audit, contact and recovery flows                                              |
| Internal administrator/trust artifact/browser | Passed role separation, Remember Me, trusted-device login/inventory and fresh-MFA denial                                                                                                        |
| Public artifact regression                    | 49 public/portfolio routes, print, PDF, metadata/headings, 404, assets and responsive checks passed                                                                                             |
| Portfolio-specific regression                 | Passed continuous icon animation, project pages, PDF and responsive browser checks                                                                                                              |
| Production transport/payment boundary         | Passed HTTP/spoofed forwarding denial, certificate-verified TLS proxy, protocol/host/client metadata checks and production mock fulfillment denial                                              |
| Artifact-only private operators               | Migration plan/status/rerun, invitation lifecycle and controlled mail processing passed outside the repository working directory                                                                |
| Dependency audit                              | Full and production-only audits report zero vulnerabilities                                                                                                                                     |
| TypeScript                                    | Frontend and backend checks passed; new worker/diagnostic/delivery test files are included in backend checking                                                                                  |
| Lint                                          | Zero errors and seven existing React-refresh warnings after formatting                                                                                                                          |
| Node 22 production build                      | Passed; actual Nitro entry and private operators packaged without native addons                                                                                                                 |
| External Hostinger SMTP                       | Not executed: exact recipient approval and subsequent inbox receipt confirmation remain pending; matching existing mailbox password copied privately into a disabled profile                    |
| Updated Windows lifecycle                     | Blocked by the owner's pre-existing npm development session on 3001; not terminated by Codex. Earlier Phase 3 lifecycle results below do not prove the new worker lifecycle                     |

The final Node 22 built-artifact run passed the full purchase-to-dashboard journey,
authority denials, interrupted confirmation retry, Temporary Password replacement,
password-before-MFA-before-business sequence, and saved-draft continuation.
Expanded checks passed homepage/detail CTA preselection, searchable country keyboard
selection, independent UK-residence/US-dial selection and a categorized Bookshop
classification. All eight requested widths passed without horizontal overflow.
Six desktop and two mobile screenshots were refreshed with fixture data and no
credentials: [desktop checkout](screenshots/02-checkout.png),
[mobile checkout](screenshots/02-checkout-mobile.png),
[desktop confirmation](screenshots/04-confirmation.png), and
[mobile confirmation](screenshots/04-confirmation-mobile.png).
The expanded checks initially found an unnamed cmdk search field; the shared
combobox now supplies the command label. The new bounded worker test initially
selected a large existing capture backlog; it now uses a validated private
outbox-ID selector to test competing claims on the intended fixture only.
The packaged-operator fixture now supplies its separate, already-required isolated
operator approval flag. Production operator authorization is unchanged.

The lifecycle harness was attempted with the explicit Phase 3 capture profile
and `--full-lifecycle`; it stopped **before spawning an application**, reporting
`Port 3001 is occupied; refusing to interfere.` The existing listener is the
owner's earlier `npm run dev` process. After closing that terminal, the exact
remaining check is:

```powershell
Remove-Item Env:BLITZ_TEST_CONFIG_FILE -ErrorAction SilentlyContinue
$env:BLITZ_NATIVE_ENV_FILE = Join-Path $env:LOCALAPPDATA 'BlitzElements/phase3/development.json'
python scripts/test-native-windows-lifecycle.py --phase3-profile-smoke --full-lifecycle
```

This verifies three Ctrl+C cycles, terminal closure, supervisor termination and
npm-owner termination, including the owned worker. It has **not** passed yet.
All Codex-started artifact servers, temporary QA servers and mail workers have
stopped. Ports 3197/3198 are released. Port 3001 remains occupied by that pre-existing
owner session; it was deliberately not killed. XAMPP/MariaDB remains untouched.

Migration 016 SHA-256:
`7bb305d55271eb3a55dd2cb57668cd2bedbb2bb55fbe2a7cf40841acf0d50ef5`.
Only the isolated `blitz_phase3_test` was migrated or written. No persistent
owner account or production account was inspected, reset, reseeded or modified.
Migrations 001–015 are unchanged. No live SMTP email was sent by automated tests.
Linux/Ubuntu and real production SMTP receipt are not locally verified.

### Phase 3.1 coverage additions

| Capability                          | Implementation                                                              | Verification                                                                          |
| ----------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Mail mode/recipient boundary        | `phase3-mail-policy.ts`, guarded private profile preparation                | `phase31-security.test.ts`, disabled live profile and no arbitrary recipients         |
| Owned delivery worker/receipts      | `phase3-mail-worker.ts`, `dev-server.mjs`, migration 016                    | `test-phase31-delivery.ts`; six-cycle Windows test remains gated on port availability |
| Truthful order confirmation         | Browser-bound `PurchaseOnboarding.order`, checkout polling                  | Real artifact purchase flow and private capture                                       |
| Non-charging provider boundary      | `checkout-provider.ts` and existing reconciliation                          | Domain outcome/replay/concurrency tests; production denial artifact                   |
| Product purchase actions            | `PurchaseAction.tsx`, home/list/detail/pricing placements                   | Artifact navigation and server product/plan mismatch denial                           |
| Country and Phone                   | Shared `international-phone.ts`, `InternationalFields.tsx`                  | Full-metadata unit cases and expanded browser selector checks                         |
| Temporary Password/reissue          | `purchase-onboarding.ts`, API login validity helper, Request Password route | Clock boundary tests, concurrent real DB replacement, active/admin protection         |
| Password → MFA → business           | Native API stage guards and `OnboardingPage`                                | Artifact onboarding journey, pre-MFA draft/upload/complete denial                     |
| Categorized business classification | `business-industries.ts`, validated Other, saved JSON/profile               | Catalogue uniqueness, real DB niches/Other validation, browser business setup         |

### Review inventory

Added: migration 016; `src/backend/phase3-mail-policy.ts`,
`src/backend/checkout-provider.ts`, `src/lib/international-phone.ts`,
`src/components/platform/InternationalFields.tsx`,
`src/components/products/PurchaseAction.tsx`,
`src/routes/_auth.request-password.tsx`, `scripts/audit-phase31.ts`,
`scripts/phase3-mail-worker.ts`, `scripts/test-phase31-delivery.ts`,
`tests/phase31-security.test.ts`, Phase 3.1 implementation/manual documentation,
and two additional mobile evidence images.

Updated: `package.json`/lock (only new Phase 3.1 dependency is
`libphonenumber-js` 1.13.19); native mail, onboarding and API modules; auth client;
purchase/auth UI; home/product-list/product-detail routes and generated route tree;
Phase 3 operator and browser/domain/operator/lifecycle tests; migration-count tests;
backend TypeScript inclusion; sanitized env template and Phase 3/local-development
documentation. The existing uncommitted Phase 3 implementation remains preserved.
No PHP files or existing migrations were removed.

## Earlier Phase 3 checkpoint

Local acceptance branch: `phase3/mock-purchase-onboarding`, based on `55a0897`.
No commit, push, deployment, production access or owner-database write was made.
Only `blitz_phase3_test` contains Phase 3 schema/fixtures. Actual owner passwords,
MFA, recovery codes, administrators and persistent records were not copied or
used for automated login testing. Owner acceptance is the next checkpoint.

## Implemented result

The actual Node 22 Nitro artifact supports development plan selection, server
quotes and expiry, billing/consent, retryable mock payment, idempotent fulfillment,
pending identity registration, encrypted recipient mail, single-use verification,
restricted one-time setup login, credential reissue, saved business drafts,
private logo validation, mandatory permanent password, native MFA, atomic central
Main Owner allocation and a real business/subscription overview. Existing active
identities retain their permanent password/MFA and must prove identity ownership
before adding a purchase; the setup-credential flow applies to pending identities.
Products administrators can review simulated order, reconciliation, contact,
onboarding, grant, delivery and audit state with existing permissions. Internal
administrators gain no product-administration permission.

## Actual executed checks

| Check                                | Result                                                                                                                                                                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Initial baseline                     | 32 TypeScript tests passed on the original clean checkpoint                                                                                                                                                                     |
| Final TypeScript unit/security tests | 36 passed, zero failed                                                                                                                                                                                                          |
| Phase 3 database behavior            | 19 passing groups; real SQL and concurrent connections, no database mocks                                                                                                                                                       |
| Native migration foundation          | 15 completed migrations; all 14 original raw checksums match the accepted pre-Phase-3 inventory; rerun, partial/checksum rejection, competing migration lock and cross-schema denial passed                                     |
| Schema comparison                    | 69 tables and declared columns, 128 indexes, 112 FK relationships, 29 CHECK constraints; required triggers retained                                                                                                             |
| Transactions                         | Existing rollback/eight concurrent operations plus Phase 3 encryption/session-finalization rollback passed                                                                                                                      |
| Credential compatibility             | Existing PHP Argon2id and native hashing/Unicode/concurrency tests passed; existing secretbox compatibility retained                                                                                                            |
| Identity foundation                  | Activation, contact verification, reset/recovery persistence, one-use tokens, roles and outbox history passed                                                                                                                   |
| Completed native services            | MFA reset, recovery regeneration, password change, trusted-device rotation/expiry/foreign-user denial, plan versions, tenant/feature/quota checks, renewal concurrency and queue exclusion passed                               |
| Retained Task Manager domain         | Real SQL CRUD, membership, comments, hierarchy/dependency concurrency, private attachment and tenant-denial suite passed; HTTP release boundary stayed closed                                                                   |
| Retained Platform domain             | Allocation, settings, invitation/replay, ownership/admin review and tenant-denial suite passed below the closed release boundary                                                                                                |
| Phase 3 Chromium artifact journey    | Complete purchase → capture → verify → temporary login → saved draft/logo → browser close/reissue/resume → permanent password → browser close/ordinary login → MFA/recovery codes → atomic business → dashboard → logout passed |
| Browser error/replay behavior        | Network and controlled 503 failures, interrupted successful payment response/retry, confirmation replay, CSRF and authorization denials passed                                                                                  |
| Responsive/accessibility             | 360, 390, 430, 768, 1024, 1280, 1440 and 1920 pixels; no document overflow; form labels, independent password eyes and keyboard activation checked                                                                              |
| Products admin artifact              | Existing dashboard/security views and writes plus new Development Purchases view passed after query correction                                                                                                                  |
| Internal admin artifact              | Dashboard/security, product-role denials including new purchase view, remember-me, trusted-device lower assurance and fresh-factor denial passed                                                                                |
| Session authority artifact           | Role/version/permission, account/member/business suspension, expiry, revocation and single-use MFA regression passed                                                                                                            |
| Public artifact regression           | 49 public/portfolio paths plus print/PDF, real PDF signature, metadata/headings, assets, 404 and existing responsive checks passed                                                                                              |
| Private packaged operators           | Artifact relocated outside the checkout: crypto check, migration plan/status/rerun, invitation creation/idempotency/resend/revoke and controlled queue delivery passed                                                          |
| Production-mode artifact             | Mock plan/checkout/payment/completion denied despite request flags; real TLS/exact TCP trust, HTTP/spoofed protocol/host/client-IP rejection and missing-peer denial passed; no database used                                   |
| npm ci                               | Passed with Node 22.24.0/npm 10.9.9; original Linux lock entries retained                                                                                                                                                       |
| Both typechecks                      | Passed                                                                                                                                                                                                                          |
| Lint                                 | Zero errors; seven pre-existing component-export warnings                                                                                                                                                                       |
| Dependency audit                     | Full and runtime audits report zero findings                                                                                                                                                                                    |
| Build                                | npm run build emits actual Node Nitro handlers and private operators; no native password addon                                                                                                                                  |
| Foreground development lifecycle     | Three real Ctrl+C cycles, ConPTY terminal closure, forced supervisor and npm-owner termination passed; all owned processes/listeners stopped                                                                                    |
| Private manual profile               | Fresh-shell BLITZ_NATIVE_ENV_FILE selection, real Phase 3 plan/session API, login/PDF/release denial and Ctrl+C passed on port 3001                                                                                             |
| PHP reference                        | 231 checks passed with migration 015 included; no database/provider connections                                                                                                                                                 |

The 19 database groups cover price/plan tampering, policy denial, quote ownership,
failed/pending/cancelled retries, immutable snapshots, payment replay, same-order
and distinct-order concurrency, reserved/arbitrary administrator protection,
outbox failure rollback, temporary credential/token expiry/reissue, permanent
password preservation, private PNG ownership, suspended/refunded/expired denial,
workspace rollback/concurrency, filtered administrative reconciliation/audit and
overlapping worker retries and explicit cross-user purchase-binding denial. Direct domain fixtures supply trusted actor/session
inputs for transactional tests; actual authentication/MFA evidence comes from the
separate browser and HTTP artifact suites.

## Corrections encountered during verification

The initial **unreleased new** migration had a string-FK collation mismatch. The
runner stopped, and only the explicitly isolated new fixture database was reset
after correcting migration 015; original migrations/ledgers were never repaired.
The new administrative audit query also needed a binary comparison across legacy
and new string collations; corrected without DDL and reverified through real SQL
and the administrator browser. Existing tests with fixed 14-migration counts were
updated for the additive migration. A TypeScript parameter-property test import
was replaced with erasable syntax. A transient npm execution cache-lock failure
was resolved using a separate private cache; clean install then passed.

Review additionally corrected the active-subscriber/no-business case so purchase
does not substitute temporary credentials for an existing permanent password or
MFA. Purchase email action links are constrained to the configured application
origin/known continuation paths, even when customer text contains hostile URLs.
Legacy email subjects retain byte-equivalent PHP templates.

## Evidence and manual acceptance

The six screenshots contain synthetic development details only. Password fields,
authenticator data and recovery codes are masked/excluded. No private capture
payload, token, password, real account hash, MFA cipher or key is committed.

- [Plan selection](screenshots/01-plans.png)
- [Checkout](screenshots/02-checkout.png)
- [Mock payment](screenshots/03-mock-payment.png)
- [Confirmation](screenshots/04-confirmation.png)
- [Business setup](screenshots/05-setup.png)
- [Main Owner overview](screenshots/06-business-overview.png)

Follow [manual-testing.md](manual-testing.md). Use the generated private Phase 3
profile, then ordinary `npm run dev`. Running the default owner profile correctly
keeps mock APIs closed and does not apply migration 015.

## Limits and future approval gates

This is the isolated development acceptance checkpoint, not a production release.
The mock gateway intentionally cannot run in ordinary production or against the
owner database. Current fixtures use NPR and PNG-only logos. No actual SMTP,
payment provider, product execution, team administration, synthetic IDs, custom
permissions, industry templates, dashboard engine or impersonation was enabled.
Browser label/keyboard checks are not a full screen-reader/WCAG certification.

Linux/Ubuntu execution and MariaDB 12.3.4 were not locally reproduced: this machine
has Windows/XAMPP MariaDB 10.4.32 and no installed Linux/WSL/Docker environment.
No test connected to the VPS. A future rollout requires explicit approval, a
verified backup, migration/checksum/collation review on the target engine,
staging Linux artifact checks and an independently authorized real-payment release
policy. Never enable the mock gateway in production or run migrations on build/
startup. Existing owner database adoption separately requires approval and backup.

For local rollback, stop the Phase 3 session and close that shell. A fresh terminal
without the Phase 3 profile returns to the unchanged owner workflow; no owner
database restoration or destructive down migration is needed. Retain the isolated
database for acceptance. All work remains uncommitted for review; neither Git
remote or published history was changed. Stop at Phase 3; do not begin Phase 4.

## Reproduction commands

Run `npm run phase3 -- init`, select the private test configuration and authorize
only this isolated fixture target:

```powershell
$env:BLITZ_TEST_CONFIG_FILE = Join-Path $env:LOCALAPPDATA 'BlitzElements/phase3/test.json'
$env:BLITZ_PHASE3_TEST_AUTHORIZED = '1'
$env:BLITZ_MIGRATION_TEST_AUTHORIZED = '1' # retained private operator test boundary
$env:BLITZ_PHASE3_MOCK_ENABLED = '1'
$env:MAIL_TRANSPORT = 'spool'
npm test
npm run test:phase3:domain
npm run test:phase3:browser
npm run test:native:database
npm run test:native:identity
npm run test:native:services
npm run test:native:tasks
npm run test:native:platform
```

Use Node 22 for the production build/artifact/browser commands. The artifact
scripts start and stop their own temporary servers. `scripts/test-auth-artifact.ts`
accepts `--products --identity --public --peer` or `--trusted --remember --peer`;
also run `scripts/test-session-authority.ts`, `scripts/test-packaged-operators.ts`
and `scripts/test-proxy-artifact.ts`. Lifecycle tests use the private
`development.json` profile at port 3001. Never point any of these at the owner or
production database. No private configuration file belongs in Git.

## Final process state

Final audit: zero application listeners on 3001/3197/3198, zero Codex application/
test/mail-worker processes, no PHP server, and localhost:3001 refuses connections.
The local MariaDB listener remains running. No detached development process is
left behind. The next application start belongs to the owner's manual acceptance.

## Changed files

<!-- PHASE3_FILE_INVENTORY -->

Files added or modified; none removed. Private configuration/capture stays outside Git.

- `.env.example` - modified
- `docs/local-development.md` - modified
- `docs/platform-foundation/14-local-development-guide.md` - modified
- `package-lock.json` - modified
- `package.json` - modified
- `scripts/migration-test-config.ts` - modified
- `scripts/test-auth-artifact.ts` - modified
- `scripts/test-database-foundation.ts` - modified
- `scripts/test-native-windows-lifecycle.py` - modified
- `scripts/test-packaged-operators.ts` - modified
- `scripts/test-proxy-artifact.ts` - modified
- `src/backend/api.server.ts` - modified
- `src/backend/config.ts` - modified
- `src/backend/http.ts` - modified
- `src/backend/mail.ts` - modified
- `src/backend/payments.ts` - modified
- `src/components/platform/AdministrationPage.tsx` - modified
- `src/components/platform/AuthPages.tsx` - modified
- `src/lib/central-auth.ts` - modified
- `src/lib/public-session.ts` - modified
- `src/routeTree.gen.ts` - modified
- `src/server.ts` - modified
- `tests/backend-foundation.test.ts` - modified
- `tests/backend-operator.test.ts` - modified
- `tsconfig.backend.json` - modified
- `backend/migrations/015_mock_purchase_onboarding.sql` - added
- `docs/platform-foundation/phase-03/README.md` - added
- `docs/platform-foundation/phase-03/manual-testing.md` - added
- `docs/platform-foundation/phase-03/screenshots/01-plans.png` - added
- `docs/platform-foundation/phase-03/screenshots/02-checkout.png` - added
- `docs/platform-foundation/phase-03/screenshots/03-mock-payment.png` - added
- `docs/platform-foundation/phase-03/screenshots/04-confirmation.png` - added
- `docs/platform-foundation/phase-03/screenshots/05-setup.png` - added
- `docs/platform-foundation/phase-03/screenshots/06-business-overview.png` - added
- `docs/platform-foundation/phase-03/verification.md` - added
- `scripts/phase3.ts` - added
- `scripts/test-phase3-browser.ts` - added
- `scripts/test-phase3-domain.ts` - added
- `src/backend/purchase-onboarding.ts` - added
- `src/components/platform/PurchasePages.tsx` - added
- `src/lib/business-industries.ts` - added
- `src/routes/_auth.onboarding.tsx` - added
- `src/routes/_auth.purchase.continue.tsx` - added
- `src/routes/_auth.purchase.verify.tsx` - added
- `src/routes/_public.purchase.index.tsx` - added
- `src/routes/business.tsx` - added
- `tests/phase3-security.test.ts` - added
