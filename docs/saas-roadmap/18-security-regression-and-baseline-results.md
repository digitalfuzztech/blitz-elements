# Phase 2 security regressions and baseline

## Command results

| Command | Result | Scope/limit |
|---|---|---|
| `npm run typecheck` | Passed, exit 0 | TypeScript |
| `npm run lint` | Passed, exit 0; zero errors, seven warnings | Before: 11,365 formatting errors, seven Fast Refresh warnings |
| `npm run test` | Passed, 11 tests | Pure frontend access/API tests |
| `npm run test:backend` | Passed, 72 PHP + 16 HTTP checks | No MySQL/provider integration |
| `npm run build:shared-hosting` | Passed; 49 public pages/platform shell | Local prerender only |
| `npm run test:shared-hosting` | Passed | 49 public routes twice, 14 shells twice, 6 redirects, 7 404s, 3 API exclusions, 7 private denials, 84 assets |
| `npm run test:portfolio` | Passed, exit 0 | Real Chromium, temporary output and owned preview |
| `php backend/tests/mysql.php --isolated-data-approved` | Refused, exit 1 | No BLITZ_TEST_CONFIG_FILE; expected fail-closed result, NOT an integration pass |
| `php -l` on new regression/loader/worker and Payments files | Passed | Syntax only; does not execute database scenarios |
| `git diff --check` | Passed | No whitespace errors; CRLF notices on touched files handled by LF normalization |

Npm still emits external environment warning `Unknown env config "min-release-age"`; no global npm configuration modified. Powershell stderr redirection can label this NativeCommandError despite underlying exit 0. Logs are in OS TEMP as `blitz-phase2-{script-name-colon-replaced-by-hyphen}.log`; ESLint before/after JSON also in TEMP. No raw configuration values are in these reports. A large PowerShell JSON-processing attempt was interrupted and replaced with Node processing; a temporary documentation generator was interrupted before any writes, then apply_patch made the documented corrections. No unreported successful database command is implied.

Portfolio assertions passed at eight widths (360–1920px): no overflow/broken images; eight project pages HTTP 200; dialogs open/close; continuous animation and reduced-motion checks; no page errors. Artifacts: OS TEMP `blitz-portfolio-TBasyj`. Preview/browser were closed by the script. Canonical Prettier comparison of all 66 changed source TS/TSX files against HEAD found no differences after formatting both versions. A preliminary raw emitted-JS comparison differed in six JSX files because Prettier splits text/explicit space children; those changes were inspected and the canonical formatting comparison passed. No design changes were made. Additional browser smoke coverage beyond the existing portfolio suite was not executed.

## Authentication, tenant and Task Manager regressions

Existing passing PHP/HTTP checks cover request validation, session rotation/logout, CSRF/origin, anonymous auth boundaries, staff/invitation role policy, expired/reused tokens, provider-result validation and webhook HMAC. Added pure configuration safety tests reject unsafe integration targets without a connection.

Prepared, **not executed**, `backend/tests/platform-regressions.php`: duplicate registration, invalid login, spool recovery, reset session invalidation, expired/reused reset tokens, disabled account, separate staff authority, two businesses, member/viewer/project permissions, cross-business project/task denial, invitations and expired/reused invites, disabled membership, product seed and selected FK/unique index metadata. Existing mysql.php checks registration/verification, active grants, Task Manager create/detail/comment and entitlement revocation. These fixtures call real services, not frontend guards; direct authenticated HTTP coverage across two tenants still needs a DB-backed HTTP harness. Existing HTTP checks cover anonymous direct API attempts only.

Task Manager source, routes and connected screens were preserved. Typecheck/build/pure access tests pass, but operational MySQL project/task/assignment/filter behavior is not verified here. Full matrix, upload/download, assignment/filter and concurrency tests remain release gates. No fake production fixtures were added.

Shared settings concern remains confirmed code behavior (`Platform::updateSettings`): product owner/manager edits common business metadata. There is no approved universal workspace owner, and current setup creates separate businesses per product. Do not silently reinterpret manager permissions. Owner must choose workspace authority before multi-product attach work. No authentication bypass or cross-tenant disclosure was reproduced by these non-DB checks.

## Payment findings and correction

Same-order concurrent/replayed Completed results are protected by `be_orders FOR UPDATE`, paid-state guard, unique `be_entitlements.order_id` and unique provider transaction reference. Existing code does not intentionally extend the same order twice. Distinct renewal orders previously locked different order rows and read MAX expiry without a shared lock, so an allowed interleaving could overlap paid durations. This is a confirmed missing serialization mechanism by source analysis, not a reproduced DB failure.

Minimal correction in `Payments::apply`: lock the matching business/product association and use an ordered locking current read of active expiry. This avoids a stale repeatable-read snapshot after waiting. Preserve server-side Khalti verification and all uniqueness/terminal refund guards. No provider initiation or price changes. Transient lock/deadlock errors still surface as retryable reconciliation failures; provider network verification must never be replaced by browser success.

Prepared `renewal-regressions.php` starts two independent PHP workers behind a parent-held association lock, then verifies total purchased duration, replay grant count and refund terminality using synthetic test-only lookup results. Worker uses verified isolated configuration and bounded InnoDB lock timeout. It never calls Khalti. This suite is syntax-checked but **unexecuted**, so lock behavior and compatibility require real isolated MySQL evidence before closure. Production Khalti, sandbox networking and ambiguous initiation recovery remain unverified.

## Migration and preservation limits

Both existing SQL files are unchanged. Prepared integration setup checks empty initialization, rerun/checksums, legacy product seeds and selected constraint metadata. Actual initialization, all indexes/unique/FK behavior and MariaDB compatibility remain blocked. Public build/artifact and portfolio browser checks provide preservation evidence, not production Apache certification. WhatsApp.php and dashboard logic were untouched; signature verification and deliberately unavailable processing remain.
