> Historical evidence only. Superseded by the [final Phase 3 report](final-report.md).
> Standalone testing accounts, permissions, credentials and workspaces described below have been removed.
> Historical screenshots of the retired accounts were removed.

# Phase 3.2 — consolidated local development

Date: 2026-12-21. Branch: `phase3/mock-purchase-onboarding`.

Implementation and automated checks completed locally. **Manual owner acceptance remains pending.** Earlier claims of successful owner verification remain withdrawn. No production operation, commit, push, merge, deployment or Phase 4 work was performed.

## Root causes and correction

Ordinary `npm run dev` selected `native/owner.json` and `blitz-new-dev-testing`. The manually onboarded subscriber was in `blitz_phase3_test`; the primary schema stopped at 014, its Phase 3 API gate rejected checkout, and its capture transport had no supervised mail child. Thus checkout returned 404 `not_found`, subscriber lookup failed, and recovery could not create a subscriber mail job. SMTP credentials being present did not enable delivery.

The owner approved the [preservation plan](runtime-consolidation/preservation-plan.md). The primary now contains the preserved subscriber and migrations 001–016. Ordinary development enables only the explicitly authorized local non-charging checkout and starts the bounded encrypted-outbox worker under the existing Windows Job Object. Both use the same private configuration and database.

## Backup and preservation evidence

Refreshed, complete private backup:

`C:\Users\Aashish Risal\AppData\Local\BlitzElements\consolidation\backups\primary-20261221T155347440Z-gXgfIi\primary.sql`

Its restricted private directory also contains `verification.json`. The 149,441-byte dump restored successfully into **`blitz_consolidation_restore_20261221155348_3b742306`**: 64 tables, 571 rows, 13 triggers, 14 migration entries, both administrators and both enrolled MFA records. No routines/events existed. The original primary snapshot remained unchanged during backup. This restoration database remains intact at 014 as a preservation reference; no database was deleted.

| Preservation check | Result |
| --- | --- |
| Native migrations | Only 015 and 016 applied to primary; original 001–014 checksums unchanged |
| Final schema verification | 71 declared application tables, 130 declared indexes, 114 foreign-key relationships, 30 CHECK constraints verified, plus migration ledger |
| Existing administrators | Original passwords, MFA ciphertext, roles/permissions, contacts, trusted devices and relevant original records unchanged |
| Original record verification | 487 original records reverified after runtime tests; routine browser/rate/outbox state excluded from byte-equality comparison |
| Subscriber identity | Original email, active status and verified contact preserved; new target IDs with mapped relationships |
| Permanent password | Exact source Argon2id hash preserved; no reset, replacement or rehash |
| MFA | Same authenticator secret resealed under the unchanged primary key; plaintext equality verified privately; replay metadata preserved |
| Recovery codes | All 10 original records and used/unused state preserved |
| Trusted devices | Two inventory/history records preserved with mapped identifiers; database-realm cookies require fresh sign-in |
| Business | Original business/profile/logo/namespace, active main-owner membership, ownership and product relationships preserved |
| Genuine purchase | Exactly one original manual order, mock payment, feature snapshot and entitlement transferred |
| Original expiry | **2027-01-19 04:28:54 UTC**, unchanged |
| Automated QA purchase | Order/payment/extra entitlement excluded; no later QA expiry imported |
| QA mail-history pointer | One newly copied QA email-history pointer was replaced with an explicit cutover-exclusion audit marker; no original primary/source audit row was changed or deleted |
| Sessions and obsolete tokens | No source authentication/browser sessions, reusable temporary credentials or recovery tokens imported |
| Source database | Read-only throughout preservation; retained intact |
| Encryption keys | Existing primary and source keys retained; no replacement key generated for either database |

Private sanitized evidence is in `%LOCALAPPDATA%\BlitzElements\consolidation`: `preservation-result.json`, `final-preservation.json`, `runtime-verification.json` and `lifecycle-six-cycles.json`. Do not publish SQL dumps, private profiles or mail capture contents.

## Runtime and mail policy

Files added for this correction:

- `src/backend/development-policy.ts` — separate persistent-development authorization from fixture authorization.
- `tests/development-consolidation.test.ts` — local/production boundary, stale selection and recipient-policy regressions.
- `scripts/consolidate-development.ts` — reviewed one-time preservation/migration/relationship transfer.
- `scripts/configure-consolidated-development.ts` — private profile consolidation, keeping the original key.
- `scripts/prepare-phase3-regression.ts` — separate capture-only fixture database preparation.
- `scripts/native-dev-preflight.ts` — guarded database/migration readiness and sanitized startup diagnostics.
- `scripts/verify-consolidated-runtime.ts` — real ordinary-runtime browser/recovery evidence.
- `scripts/verify-development-preservation.ts` — final read-only compatibility/schema/original-record comparison.
- `scripts/exclude-imported-qa-mail-history.ts` — narrowly scoped replacement of the newly copied QA pointer with a cutover audit marker; no original-history deletion.
- This report and sanitized consolidated checkout screenshots.

Runtime files modified: `src/backend/config.ts`, `purchase-onboarding.ts`,
`checkout-provider.ts`, `phase3-mail-policy.ts`, `mail.ts`, and
`scripts/native-environment.mjs`, `dev-server.mjs`, `phase3-mail-worker.ts`,
`migration-test-config.ts`. Existing SQL migrations, website components and
production reverse-proxy/security implementation were not modified for this correction.

Verification files modified: `scripts/test-phase3-domain.ts`,
`test-phase3-browser.ts`, `test-phase31-delivery.ts`, `test-native-lifecycle.mjs`,
`test-native-windows-lifecycle.py`, and `tsconfig.backend.json`. Phase 3 fixture
guards now target the new regression database; the browser suite additionally
checks password/MFA persistence across restart. Existing Phase 3 screenshot
evidence was refreshed with isolated test data.

Documentation/template updates: `.env.example`, `docs/local-development.md`,
`docs/platform-foundation/14-local-development-guide.md`, and Phase 3 `README.md`,
`verification.md`, `manual-testing-phase31.md`, and the historical runtime audit.
No source file was removed. Inherited uncommitted Phase 3 work remains present;
this inventory describes this consolidation correction, not all changes on the branch.

Canonical private configuration remains:

`%LOCALAPPDATA%\BlitzElements\native\owner.json`

The previous profile is retained privately as `consolidation\owner-before-consolidation.json`. The database credentials and original primary MFA key were preserved. Hostinger mailbox credentials were read only from the existing authorized private SMTP profile.

Startup prints environment, database name, applied migration count, application URL, checkout availability, transport and supervised-worker status. A guarded connection verifies the actual XAMPP database; checkout startup fails on missing/conflicting migration checksums. Startup does not apply migrations or create accounts. Conflicting inherited values are rejected. Isolated development startup requires a separate explicit `BLITZ_DEV_ISOLATED_AUTHORIZED=1` flag, preventing stale test-profile variables from silently selecting another database.

The approved owner profile selects SMTP with TLS/SSL port 465, the Products authenticated mailbox, registration alias and Products reply-to. Live sending is restricted to the single approved recipient. New notifications to other local administrator addresses are captured privately, preserving their workflows without sending externally. They are never labeled SMTP delivery. `MAIL_TRANSPORT=spool` selects private capture for all recipients; automated tests always use capture. Keep `MAIL_SPOOL_PATH` outside the repository and do not publish capture files.

New configuration fields:

- `BLITZ_DEVELOPMENT_CHECKOUT_AUTHORIZED=1`: private owner profile only, exact local Windows/XAMPP database and origin. Production rejects this setting.
- `BLITZ_DEV_ISOLATED_AUTHORIZED=1`: explicit isolated development launcher only; unnecessary for ordinary development.

Existing live-mail authorization/recipient fields remain private. No passwords, keys or tokens belong in `VITE_` variables, command arguments or Git.

The worker preserves encrypted outbox payloads, bounded retries, connection-scoped atomic delivery claiming, attempt history, transport receipts and expiry cleanup. It runs as an owned foreground-session child. It does not promote historical capture jobs into SMTP jobs.

## Actual SMTP result

The actual ordinary-development Forgot Password page submitted a legitimate request for the transferred subscriber. It created an encrypted recovery job in the **primary** database. The supervised primary worker recorded **SMTP acceptance**, with a reset link pointing to `http://localhost:3001`. The password, MFA ciphertext and MFA replay state were unchanged afterward. No reset was completed by Codex.

**Updated 2026-12-22: the owner confirmed receipt of the correct reset-link email.**
The missing-email investigation is closed. This confirms ordinary recovery mail,
not the new Phase 3.4 workflows. Registration, verification, temporary-password/reissue,
password-confirmation and onboarding messages were exercised through private capture
in the isolated database. No temporary password was issued to the activated genuine
subscriber and no new external registration-message receipt is claimed.

## Automated verification

Reproducible fixture commands (a separate terminal; these variables are for tests,
not ordinary development):

```powershell
$env:BLITZ_PHASE3_TEST_AUTHORIZED = '1'
$env:BLITZ_TEST_CONFIG_FILE = Join-Path $env:LOCALAPPDATA 'BlitzElements/phase3-regression/test.json'
node --import tsx scripts/test-phase3-domain.ts
node --import tsx scripts/test-phase31-delivery.ts
node --import tsx scripts/test-phase3-browser.ts
```

The regression database/profile already exist. If preparing a fresh local test
installation, `node --import tsx scripts/prepare-phase3-regression.ts --isolated-regression-approved`
creates only the explicitly named regression database and capture fixture plans.
Do not use the old `phase3/test.json` or `phase3/development.json` for fixture suites.
Close the test terminal before ordinary `npm run dev` so its test variables cannot
leak into manual development. The launcher rejects stale test selection.

| Check | Actual result |
| --- | --- |
| Clean installation | `npm ci` passed; zero reported vulnerabilities |
| Frontend/backend TypeScript | Passed |
| ESLint | Zero errors; seven existing React-refresh warnings |
| Node test suite | 43 tests passed, zero failed |
| Phase 3 real SQL domain suite | 20 behavioral groups passed in `blitz_phase3_regression_test` |
| Mail retry/concurrency suite | Failure/retry persistence, overlapping workers, one receipt and expired-payload cleanup passed; capture only |
| Native database foundation | All 16 checksums, schema, rerun, partial/checksum rejection, migration lock, cross-schema denial, rollback and eight concurrent operations passed |
| Identity and completed services | Activation, recovery/reset and contact replay, preserved MFA, provisioning, trusted-device rotation/revocation/policy, renewal/payment concurrency and release/tenant denials passed |
| Task/Platform domain services | Existing isolated suites passed; public execution boundaries remain closed |
| Session authority | Role/version, account/member/business suspension, expiry and revocation tests passed |
| Node 22 Phase 3 artifact browser | Complete purchase→verification→temporary sign-in→permanent password→MFA→business→dashboard→logout passed |
| Password persistence | Isolated subscriber returned to the same business using permanent password plus existing MFA after browser closure, application restart and database reconnection |
| Responsive Phase 3 browser | 360, 390, 430, 768, 1024, 1280, 1440 and 1920 pixels passed, with sanitized screenshots |
| Administrator artifact browser | Internal/products dashboards, role separation, invitations, subscriber suspension/restoration, security pages, trusted devices and Remember Me passed |
| Recovery artifact browser | Existing activation/recovery/reset/contact forms passed with real SQL, encrypted tokens, password persistence, preserved MFA and replay/expiry checks |
| Public artifact browser | 49 public/portfolio routes, print/PDF, metadata/headings, 404 and responsive checks passed |
| Portfolio browser suite | All eight project pages, responsive layouts, image galleries, continuous animation and reduced motion passed |
| Private packaged operators | Artifact-only migration inspection/rerun, idempotent invitations/resend/revoke and capture delivery passed in isolated database |
| Proxy artifact regression | HTTPS/TCP proxy verification, spoofed protocol/host/missing-peer rejection passed; Windows pipe rejected as unverified Unix transport |
| Production build | `npm run build` passed; actual artifact also built/tested with Node **22.24.0**, no native password addon |
| Dependency audit | Full `npm audit`: zero reported vulnerabilities |
| Foreground lifecycle | Six consolidated cycles passed: three Ctrl+C, terminal close, supervisor kill and npm-owner kill; port and workers released |
| Duplicate startup | Occupied port rejected without stopping unrelated processes; fixed port reclaimed afterward |
| Ordinary runtime | Homepage/detail CTA, real checkout rendering, mobile overflow, recovery form→primary outbox→supervised SMTP acceptance passed |

Primary database checks were limited to approved migration/preservation, startup, anonymous/browser/bootstrap and the legitimate recovery request. Destructive/mutating security fixtures used `blitz_phase3_regression_test` or `blitz_typescript_migration_test`. No fixture cleanup ran against the primary or source subscriber database. The ordinary installed development Node is 24.13.0; production compatibility was separately verified with the existing private Node 22.24.0 executable. No global Node installation was changed.

An early browser rerun failed on a test-selector encoding mismatch; selectors were corrected. The new restart regression initially used the wrong MFA field label; it was corrected and passed. An early lint formatting error was corrected. These failures are not reported as passes until the successful reruns above.

## Manual owner acceptance

1. Start MariaDB in XAMPP. Open this project in PhpStorm.
2. In a fresh ordinary project terminal, run **`npm run dev`**. No profile override is needed.
3. Confirm startup identifies `development`, `blitz-new-dev-testing`, 16 migrations, `http://localhost:3001`, enabled non-charging checkout, SMTP and the supervised worker.
4. Open **http://localhost:3001**. From the homepage WhatsApp product card choose **Choose Your Plan**. Repeat from `/products/whatsapp-automation`; both should open the approved NPR 100 / 30-day development plan without “Endpoint not available”. No money is charged and unfinished execution modules remain unavailable.
5. Open `/login`, enter your existing permanent password privately, and complete your existing authenticator challenge. Do not share either value. Confirm your existing business and original purchase expiry appear on `/business`.
6. Log out. Close the browser, stop development with Ctrl+C, then run `npm run dev` again. Repeat sign-in and the existing MFA challenge.
7. Open `/forgot-password` and enter your registered email. Wait for the actual inbox message. Check spam if necessary. Confirm receipt separately from the generic request response. Request a fresh message if the prior 30-minute link expired.
8. Only if you choose to reset, use the legitimate emailed link and set your new password privately. Then sign in using that password **and the existing authenticator**. Business authority must remain intact. Codex did not change your password.
9. An active account must not receive a temporary onboarding password through **Request Password**. New subscriber registration/temporary-password journeys are covered in the isolated capture suites; another live recipient requires explicit approval.
10. Stop development with Ctrl+C. `http://localhost:3001` must become unavailable. XAMPP remains under your control.

Please explicitly confirm checkout, existing-password/existing-authenticator login, preserved business/subscription, recovery email receipt (and reset if you elect it), and login after restart. Until then manual acceptance is **pending**.

Sanitized current screenshots: [desktop checkout](runtime-consolidation/consolidated-checkout-desktop.png), [mobile checkout](runtime-consolidation/consolidated-checkout-mobile.png). They contain no credentials or entered account data.

## Rollback and remaining boundaries

Retain the private backup and untouched source database. Before any recovery, stop the owned application session. Additive migrations do not have an automatic destructive down migration. Do not restore over primary or remove transferred records automatically. A runtime rollback can restore the prior private profile/code while retaining the existing encryption key, but its checkout gate/worker behavior will return to the earlier limitations. Database recovery/overwrite requires separate review and approval.

The one-time migration/transfer scripts refuse an already migrated target; do not rerun them as ordinary startup or seeding. The new primary plan is explicitly development-only; no final commercial pricing was introduced. Production rejects the local checkout flag, and no unrestricted simulated settlement was enabled. Linux Unix-socket positive proxy testing was not performed on this Windows host; existing TCP/HTTPS proxy protection was preserved. Build retains a preexisting portfolio-logo CSS URL warning; public asset/portfolio/PDF checks passed.

All Codex-started application, browser-preview and mail-worker processes must be stopped before handover. Production environment, database, administrator credentials, VPS, Nginx, Cloudflare, DNS and systemd remain untouched. No deployment readiness or manual acceptance is claimed.
