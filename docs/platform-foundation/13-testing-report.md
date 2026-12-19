# Testing Report

## Phase 2 and login correction — 2026-12-17

| Check | Observed result |
| --- | --- |
| CSRF collision reproduction | Shared cross-port cookie produced 403 csrf_failed before correction; scoped cookies pass the same interleaving |
| Actual seeded accounts | 12 persistent-browser groups passed for both identities, enrollment/challenge, dashboards, refresh/logout; left unenrolled for owner setup |
| Phase 2 MariaDB administration | 51 assertions passed |
| Pending owner / audit rollback / queue failure | 10 assertions passed |
| Administrative Chromium/responsive | 68 assertions passed across both families and eight widths |
| Administrative password change/recovery | Eight actual browser groups passed; owner initial passwords untouched |
| Owner recovery delivery | Both actual owner messages processed by background worker into branded private capture; not real SMTP |
| Seeder idempotence | Both existing hashes unchanged byte-for-byte on repeat invocation |
| Phase 1 regressions on new isolated DB | 158 authentication + 48 negative/security assertions, six concurrency groups / 16 PHP workers |
| PHP unit/security / HTTP | 133 / 19 passed |
| Frontend / TypeScript / lint | 13 passed / passed / no errors, seven existing Fast Refresh warnings |
| Composer audit | No reported advisories |
| Standard/shared builds | Passed |
| Shared artifact checks | 49 public routes, 26 private shells, API/private-path checks passed |
| Portfolio Chromium | Passed, all original project routes/assets/animation/PDF checks |
| Deployment packaging | Passed, local setup/seeder/loop excluded and local DB exception methods disabled |

Owner DB contains two administrators, zero businesses, no bulk fixtures; contacts remain genuinely unverified with explicit local_operator basis. Test fixtures/mutations run only on blitz_foundation_phase2_test. Original databases were not migrated/reset/reseeded. Test data is retained, not destructively cleaned.

Security coverage: platform family isolation, all four subscriber-role denials, mandatory MFA stage, revoked/expired sessions, recent assurance, self/platform target protection, independent security-monitor permission, foreign notification denial, reason/history, account/business status and session revocation, no catalogue launch, safe legacy review without grants, actual audit actor and transactional rollback. Pending owner activation/replay was tested without creating a business scope. SMTP failure fixture performs no network send; retry attempt and expired ciphertext erasure were checked.

Responsive widths: 1920,1440,1280,1024,768,430,390,360. Private screenshots: foundation/phase2-screenshots (desktop/mobile dashboards, subscriber listing, invitations, catalogue, audit). Secrets are masked. Normal-profile testing uses a dedicated persistent Chromium profile and deliberate stale cross-port state; the owner's private personal Chrome profile was not opened.

Loaded screenshots of the actual persistent owner dashboards are owner-internal_admin-1440.png, owner-internal_admin-390.png, owner-products_admin-1440.png and owner-products_admin-390.png. They show the real empty subscriber/business state, six catalogue records, zero launched products and actual security activity from verification. Other screenshots use explicitly isolated fixtures. The final owner stack was restarted and returned 200; the mail worker remains running. Isolated browser servers were stopped without deleting their data.

Corrections found during verification: Windows refused isolated PHP port 8084, so a free loopback port was selected; owner URL stayed fixed. A catalogue FK collation mismatch caused reviewed partial migration recovery. XAMPP's non-strict session mode silently truncated a deliberately oversized audit test value; application DB connections now set STRICT_ALL_TABLES session mode, and injected audit failure correctly rolls back the status change. Queue regressions were updated to drain retained isolated jobs, and workers now inherit explicit isolated test approval. These corrections did not disable security controls.

Unverified release items: real Hostinger SMTP receipt, registration sender authorization, real mailbox ownership, production hosting/Apache behavior, least-privilege credentials, independent audit retention and restoration exercises. No claim of full future-product isolation, deployed security certification or Phase 3 functionality.

## Earlier phase results

## Phase 1 results — 2026-12-17

| Verification | Result |
| --- | --- |
| PHP unit/security | 125 checks after six migrations and local-boundary negatives |
| PHP HTTP boundary suite | 19 checks |
| Centralized MariaDB authentication | 158 assertions across six roles |
| Additional MariaDB negative/security tests | 48 assertions |
| Legacy upgrade/preservation | 17 checks after six migrations |
| MariaDB concurrency | Six groups, 16 independent PHP workers |
| Real Chromium authentication | 133 full activation/enrollment assertions plus a 127-assertion enrolled-account repeat; all six roles, no API mocks |
| Frontend unit tests | 13 passed |
| TypeScript / lint | Passed; seven existing Fast Refresh warnings |
| Standard / shared-hosting builds | Passed |
| Shared-hosting artifacts | 49 public routes, 23 private shells, API/private-path exclusions |
| Portfolio Chromium regression | Passed |
| Deployment packaging | Passed, local exceptions disabled and bootstrap commands excluded |
| Phase 1 standalone containment | 17 HTTP boundary/stage checks |

Commands: npm run test:foundation; npm run test:foundation:browser; npm run test:backend; npm test; npm run typecheck; npm run lint; npm run build; npm run build:shared-hosting; npm run test:shared-hosting; npm run package:deployment; npm run test:portfolio. No package was deployed.

Fixtures cover two businesses, independent six-role accounts, duplicate Jacob Tully IDs, pending/unverified/suspended users, suspended/removed memberships and MFA-enrolled/unenrolled cases. Shared-contact recovery targets the selected identity. A single test identity with two memberships and an explicit platform role remains restricted to the membership selected by its synthetic identifier; submitted business/role substitutions do not change it. Negative tests cover role manipulation, cross-user membership constraints, Main Owner demotion FK, stale assurance, TOTP/code replay, expiry, session/version/role invalidation, account/IP limits and transaction rollback. Concurrency covers namespaces, identifier reservation, activation and idempotent invitation creation. Legacy snapshots preserve user/business/product-owner/admin-flag/audit records without granting new authority.

Browser tests exercise actual activation, password creation, email/synthetic login, TOTP enrollment, recovery-code challenge, correct redirects, refresh, personal security, session revocation, recovery email/reset, reauthentication, recovery-code regeneration and logout. The final enrolled-account repeat also verified the unique password-field labels after the accessibility correction. Desktop/mobile screenshots cover activation/login/enrollment/challenge/security and all six identity pages; secrets and codes are masked. Private artifacts: LocalAppData/BlitzElements/foundation/screenshots.

Production SMTP delivery, actual Apache deployment, NTP operations, production backups/restoration, independent audit sink, WebAuthn and independent penetration testing remain unverified release controls. No comprehensive isolation claim is made for unimplemented products.

Existing build warnings remain: Vite tsconfig-path advisory and portfolio logo reference resolved at runtime. Early browser attempts exposed pre-hydration native submission and a test response-body/navigation race; both corrected before successful complete runs. A replay test originally regenerated the code after the clock advanced; it now reuses the exact accepted code. Concurrent idempotent requests exposed deadlocks; rollback-safe bounded retries added and verified. An ACL tightening command temporarily denied file reads; explicit file/directory grants corrected it and local access was reverified. Endroid's constraint was narrowed to the PHP 8.2-compatible 6.0 line, and enrollment/browser tests rerun successfully.

## Historical Phase 0 results

2026-12-17 checkpoint. These results do not establish the full foundation definition of done.

| Command | Result |
| --- | --- |
| php backend/tests/run.php | 112 unit/security checks passed; no DB connection |
| node scripts/test-foundation-boundary.mjs | 13 browser/HTTP checks passed against actual local PHP and MariaDB |
| npm run typecheck | Passed |
| npm test | 13 frontend tests passed |
| npm run lint | Zero errors; seven existing Fast Refresh warnings |
| npm run build | Passed |
| npm run build:shared-hosting | Passed; 49 public HTML pages and platform shell |
| npm run test:shared-hosting | Passed static artifact checks: public routes, shells, redirects, assets, API exclusions and private-path denials |
| npm run test:portfolio | Chromium portfolio checks passed |

Real browser checks: legacy customer email/password login, cookie rotation/HttpOnly/SameSite, actual session identity, logout, unauthorized admin access, missing CSRF rejection, public registration denial and blocked legacy product/payment/onboarding endpoints. No mocked responses or API interception. Existing private credentials loaded without printing. Login creates its usual session/audit/rate-limit records in persistent local development DB; no fixtures, DDL, grant or destructive operations performed. No production DB used.

Desktop/mobile screenshots cover login only, at 1440 and 390. Requested five-layout dashboard screenshots cannot be supplied because these dashboards are not implemented. Private artifacts: LocalAppData/BlitzElements/local-runtime/foundation-screenshots.

Not run: new six-role authentication, MFA, recovery code replay, centralized tenant isolation, delegation/Main Owner protection, investigation approval/access/evidence tests, concurrency, isolated fixture MariaDB suite, complete responsive/accessibility matrix, SMTP delivery, production hosting verification or independent security assessment. Persistent local DB is unsuitable for the old fixture suite. Provision a separate least-privilege isolated test DB before full migration/fixture testing.

Legacy integration and browser scripts assume product access remains enabled; they are superseded only for this containment checkpoint, not claimed as passing new foundation acceptance. No full backend HTTP suite result claimed.

Build warnings: existing unresolved portfolio logo reference retained for runtime resolution; Vite tsconfig paths advisory. Initial lint attempt found formatting errors in newly written files, corrected with Prettier; final lint passed with the seven existing warnings.


## Phase 2.1 verification checkpoint

See [current refinement report](phase-02.1-authentication-refinement-report.md) for the exact commands, isolated fixture order and result table. Verified: 220 PHP unit/security checks, 19 HTTP checks, 65 syntax checks; existing 158+48 authentication and 51+10 administration MariaDB assertions; new 126 trust/policy assertions and 17 negative/race checks; 16 existing concurrency workers plus two trust workers; 68 administration browser assertions, 8 recovery groups, 82 new browser assertions, 5 full browser restart checks, 12 subscriber navigation checks and 16 additional MFA/security viewport checks. Frontend 13 tests, TypeScript, lint (seven existing warnings), Composer audit, both builds, packaging/static checks and portfolio/PDF regressions passed. An initial static test expected a literal Login link in prerendered HTML; its expectation was corrected to require a neutral session placeholder and prohibit private context. A service-start test initially ran before Vite was listening; the startup command now waits for session/CSRF readiness. No authentication checks were disabled. Real SMTP acceptance/receipt remain incomplete; TLS connection/greeting alone passed.


## Phase 2.2 verification

See [Phase 2.2 report](phase-02.2-ui-and-configuration-report.md) for exact scope, configuration and limitations. Verified 22 configuration checks, 5 real MariaDB queue-policy checks and 290 new browser checks across the eight requested viewport widths. Existing administration browser (68), recovery/change (8 groups), authentication MariaDB (158+48), administration DB (51+10), trust/persistence DB (126) and concurrency (16 workers) suites passed, along with PHP 220 + HTTP 19 checks, 13 frontend tests, TypeScript, lint (seven baseline warnings), Composer audit, both builds, packaging/static checks and portfolio/PDF regression. No mocked authentication or owner password/factor mutations were used. Initial overlapping browser fixture consumption caused a recovery test timeout; a fresh sequential isolated rerun passed. SMTP password/authentication/alias receipt remain unverified. Production artifact rejects development configuration; owner and test dotenv selection boundaries were tested.
# Phase 2.4 current evidence

The current executed regression results, measurement conditions, performance samples, private artifact paths and limitations are in [Phase 2.4](phase-02.4-final-reliability-and-performance-report.md). Earlier counts below are retained as historical checkpoints rather than relabeled as current executions. [Combined Phase 2 acceptance](phase-02-final-acceptance-report.md) distinguishes application review from production readiness and unverified SMTP delivery.
