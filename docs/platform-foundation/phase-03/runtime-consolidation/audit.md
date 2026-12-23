# Ordinary development runtime investigation

Date: 2026-12-21. Branch: `phase3/mock-purchase-onboarding`.

This is the pre-approval investigation. The owner subsequently approved the
preservation plan; see [Phase 3.2 execution and current status](../phase-3.2.md).

## Acceptance withdrawn

Previous owner-verification claims for checkout, subscriber sign-in and password recovery are withdrawn. These workflows are not accepted. Historical isolated test results and SMTP acceptance do not establish that ordinary `npm run dev` works. No new mailbox receipt or successful owner login is claimed in this investigation.

## Actual runtime and configuration

The existing, owner-started listener at `127.0.0.1:3001` was inspected without restarting it. Its supervised Node process uses the native owner profile, primary database, capture transport, and primary encryption key. The configured SMTP password is present, but that does not select SMTP delivery.

| Private profile | Database | Environment | Applied migrations | Phase 3 checkout | Mail transport | Worker selected by current launcher |
| --- | --- | --- | --- | --- | --- | --- |
| `native/owner.json` | `blitz-new-dev-testing` | development | 001–014, checksums verified | Disabled | spool/private capture | No |
| `phase3/development.json` | `blitz_phase3_test` | test | 001–016, checksums verified | Enabled | spool/private capture | Yes |
| `phase3/smtp-manual.json` | `blitz_phase3_test` | test | 001–016, checksums verified | Enabled | SMTP, one approved recipient | Yes |

Profiles are outside Git at `%LOCALAPPDATA%\BlitzElements`. All three manual profiles specify `http://localhost:3001`. Automation also uses `blitz_phase3_test`, with a separate origin. This shared manual/automated database is an isolation defect in the development workflow.

`npm run dev` invokes `dev-node.mjs`, Windows Job Object supervision, and `dev-server.mjs`. The native environment loader defaults to `native/owner.json`; an explicit profile overrides the default. Existing shell variables take precedence over profile fields. `BLITZ_TEST_CONFIG_FILE` selects the isolated test configuration path instead. This permits stale inherited variables to produce a mixed configuration. Native Vite uses `envDir: false`; changing the repository `.env` does not select the Phase 3 profile.

The API is dispatched through `src/server.ts` and `src/backend/api.server.ts`. Phase 3 routes are registered, but their release gate requires an explicitly authorized isolated test configuration. The current mail-child startup has a similar test-profile restriction. No second PHP server or proxy is responsible for these failures.

## Reported failures

### Checkout: reproduced through the actual browser-facing server

`/purchase` displayed **Endpoint not available.** Network evidence:

| Request | HTTP status | Application code |
| --- | --- | --- |
| `GET /api/v1/phase3/plans` | 404 | `not_found` |
| `POST /api/v1/phase3/checkout` | 404 | `not_found` |
| `POST /api/v1/phase3/payment` | 404 | `not_found` |

The configured release gate rejects these requests before database connection/session initialization. No cookies were set. Browser authentication bootstrap was blocked during this diagnostic to avoid writes to the primary database. Evidence: [HTTP results](./checkout-http-evidence.json) and [browser screenshot](./ordinary-runtime-checkout-failure.png).

### Existing subscriber login: database mismatch confirmed

The approved subscriber is absent from primary users, verified contacts and login identifiers. Its single active identity exists in `blitz_phase3_test`, with a permanent Argon2id password, verified contact, enrolled MFA, completed onboarding, and main-owner business membership. Ordinary login therefore cannot verify that stored password: it looks in the other database and follows the generic invalid-credentials path. No password reset, credential disclosure, duplicate-account creation, or owner authentication attempt was performed.

### Forgot Password: identity lookup and transport mismatch confirmed

The primary login-identifier lookup finds no subscriber. Recovery intentionally returns its enumeration-safe response without creating a token/outbox job for a nonexistent identity. In addition, ordinary development selects capture transport and starts no mail worker. Existing SMTP credentials alone cannot deliver mail. No live message was sent in this investigation.

Login and recovery HTTP POSTs were deliberately not executed against the primary database: they create sessions, rate counters, security records and potentially tokens/jobs. They require the separately requested write approval. Their database-selection causes are established through read-only queries and source tracing; they are not reported as successful HTTP reproduction or correction.

## Preservation findings

- Primary: two existing administrator identities, zero businesses, zero plans. Both administrator MFA enrollments remain present. Applied 001–014 checksums match repository bytes; 015/016 are pending.
- Source: one approved subscriber, one business, completed onboarding, two trusted-device records, and two mock purchases. One purchase is explicitly an automated SMTP QA record and must be excluded.
- Preserve the original manual purchase expiry `2027-01-19 04:28:54`; the QA purchase's later expiry must not extend it.
- The referenced plan is development-fixture metadata, not approved final pricing. Primary currently has no plan. A new manual-development plan requires explicit approval; synthetic plan records must not simply be bulk-copied.
- Source subscriber MFA decrypts with the source profile key, not the existing primary key. A nonpersisted compatibility check successfully sealed the same secret under the existing primary key and verified the round trip. Neither key was changed. Existing administrator encrypted records must retain their existing key.
- Read-only collision checks found no current user-ID, email/identifier, business-ID, namespace, membership-ID or referenced-plan-ID conflicts. Recheck at execution time; use explicit ID mapping rather than assuming IDs are portable.
- No blocking subscriber-specific login/recovery throttle was found in the primary lookup. No rate limits were cleared.

## Backup and isolated rehearsal

Private verified backup:

`C:\Users\Aashish Risal\AppData\Local\BlitzElements\consolidation\backups\primary-20261221T153107235Z-Htz8vu\primary.sql`

The complete nonempty SQL backup is 149,441 bytes. Its private verification manifest records integrity, restored schema/data equality, migration checksums and critical-account checks. Credentials were supplied through a temporary private options file, removed after use. SQL/credentials/account secrets were not added to Git.

Restoration succeeded into **`blitz_consolidation_restore_20261221153108_a52a3a92`**: 64 tables, 571 rows, 13 triggers, 14 migration entries, both administrators and their enrolled MFA. There were no routines/events to restore. Source records remained unchanged throughout backup verification.

Subsequently, only that isolated restoration database received the native-runner migration rehearsal: 015 and 016 applied, all 16 checksums verified, rerun succeeded, all original tables/schema/records remained identical, and eight new tables were empty. The restoration database is now at 016; the immutable backup still represents primary at 014. The primary database remains at 014. No database was deleted and no subscriber was transferred.

Application logic, ordinary private profile and primary database are unchanged by this investigation. Correction and final end-to-end verification remain pending the [preservation plan approval](./preservation-plan.md).

## Checks executed at this checkpoint

| Check | Actual result |
| --- | --- |
| Frontend TypeScript | Passed |
| Backend TypeScript, including investigation tools | Passed |
| `npm test` | 40 passed, zero failed |
| ESLint | Zero errors; seven existing React-refresh warnings |
| Runtime dependency audit (`--omit=dev`) | Zero reported vulnerabilities |
| Portfolio browser regression | Passed eight responsive widths and all eight project pages, animation, reduced motion, image/gallery and overflow checks using the existing static preview artifact |
| Ordinary-runtime checkout browser/HTTP diagnostic | Reproduced the reported failure; all three Phase 3 requests rejected by gate |
| Primary full backup/restoration | Passed; primary unchanged |
| Native migrations on isolated restored clone | 015/016 passed; second application safe; original records unchanged |
| Actual subscriber password/MFA login, recovery SMTP and owner mailbox receipt | Not verified; blocked on approved primary preservation/cutover |
| Full mutable domain/browser suites | Not rerun against the source database containing the real subscriber; separate fixture database required |
| New production build, ordinary-runtime lifecycle cycles | Not performed at this approval checkpoint; no application runtime code changed |

No Codex-started application or mail worker remains running. The preexisting owner-started listener on port 3001 was deliberately left untouched. Portfolio temporary browser/server processes exited normally. No production systems were accessed, and no commit/push/merge was made.
