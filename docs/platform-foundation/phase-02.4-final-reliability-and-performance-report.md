# Phase 2.4 — reliability, branding and performance

Local review checkpoint on `foundation/security-audit`, 18 December 2026. No commit, push, deployment, production access, schema migration, owner reseed or Phase 3 work.

## Reproduced authentication failure and root cause

Before changing application code, Chromium fresh contexts reproduced `403 csrf_failed` and “Refresh the page and try again.” on both localhost:8080 and localhost:8081. The canonical localhost:3001 returned the expected `401 invalid_credentials` for the same unknown fixture identifier. Private evidence: `phase24/before-port-audit.json` and masked `before-login-8080.png` / `before-login-8081.png`.

The two alternate Vite processes were this repository's plain `npm run dev` instances without an explicit PHP target. Vite's old fallback selected PHP 8082, which loaded a legacy private runtime with APP_URL localhost:3000 and database `blitz_dev_test`. The browser Origin 8080/8081 therefore failed the backend's CSRF/origin boundary before password verification. The two backends already had different isolated cookie names. This reproduced failure was incorrect proxy/runtime selection, rather than proof that the former cookie collision had returned.

### Actual local inventory

Process ownership, command lines, working directories and allowlisted environment selectors were inspected. Private configuration values were not dumped. PIDs are observations and can change.

| Port         | Audited service                                                        | Resolution                                                                                                             |
| ------------ | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 3001         | Current project Vite, PID 16180; explicit PHP 8083 and owner selectors | Recommended frontend: http://localhost:3001                                                                            |
| 8083         | PHP development server, PID 17532                                      | API backend: http://127.0.0.1:8083; ordinary HTML visits redirect to the frontend under the exact local owner boundary |
| 8080 / 8081  | Additional Vites from this repository, PIDs 38616 / 40988              | Document requests redirect to localhost:3001; alternate-origin mutations fail with 409                                 |
| 3000         | Older Vite from this repository, PID 8336                              | Also redirects documents to canonical frontend; no unrelated application redirected                                    |
| 8082         | Legacy PHP, PID 17236, legacy origin/database                          | Left running and unchanged; not an owner frontend entry point                                                          |
| 3002 / 57324 | Explicit isolated browser-test Vite/PHP started for this checkpoint    | `blitz_foundation_phase2_test`, private capture transport; never the owner database                                    |
| 80 / 443     | XAMPP Apache, PID 27032, C:/xampp/htdocs                               | Separate DocumentRoot, untouched                                                                                       |
| 8084         | Additional Apache listener                                             | Unrelated, untouched; elevated command details unavailable                                                             |
| 3306         | Local XAMPP MariaDB, PID 26096                                         | Owner database remains `blitz-new-dev-testing`                                                                         |

The existing owner mail loop was retained. Both it and PHP use the existing owner.php, owner-mail.php and backend.env selectors in `%LOCALAPPDATA%/BlitzElements/foundation`. No secret or SMTP setting was changed.

## Durable correction

- Vite's default API proxy now targets 8083. This project's noncanonical listeners redirect GET/HEAD documents to localhost:3001; 127.0.0.1 aliases also canonicalize. No permissive CORS, wildcard origin, credential-forwarding POST redirect or backend origin exception was added.
- An explicitly configured isolated 3002 test server remains separate. Nonloopback development hostnames fail closed.
- `npm run dev` and the compatibility `npm run preview:php` reuse a healthy canonical runtime or invoke the guarded existing foundation launcher. They refuse to replace occupied unhealthy ports. `npm run dev:vite` remains the low-level command.
- The development-only PHP router canonicalizes HTML visits only for CLI development server 8083, the exact authorized owner database and the exact canonical APP_URL. API routing and production application authorization are unchanged.
- Concurrent session observations share one in-flight no-store request. Settled observations are not cached as authorization. Public navigation retains its presentation-only refresh/cross-tab behavior; every protected backend operation retains independent checks.
- Invalid credentials, expired form/CSRF, network failures, rate limits and unavailable/non-JSON services receive distinct limited messages. A CSRF-rejected login can refresh state and retry once; other mutations are never automatically replayed. A synchronous submission guard prevents double submission.

Real browser stale-profile testing replaced only an isolated fixture browser cookie, forced a stale form token, observed `[403, 200]`, resumed the two-factor challenge and confirmed administration remained denied before the second factor. Owner credentials were not used or altered.

## Branding and loader

`HeaderBrand` restores the repository's earlier approved 48px sunburst plus “Blitz Elements” typography with its existing orange text treatment. Public header/mobile drawer use it without increasing header height or altering Login/Dashboard styling. Authentication, dashboard and footer full-logo variants remain intact; no artificial white fields returned.

The entry overlay now layers warm white, a deep navy radial atmosphere below the lower-left corner and a restrained amber ambient highlight. A decorative 4.5% opacity sunburst sits beyond the right edge; foreground and watermark reuse one optimized transparent resource. The foreground has a one-shot 760ms restrained ignition, settles during slow loads and exits immediately on readiness with a 160ms fade. The slim 180–300px track retains an indeterminate orange/amber electrical leading edge and finishing illumination, without fake percentages.

There is no minimum display timer, wait for window.load, external fonts, SMTP, analytics or below-fold image completion. The root's first post-hydration animation frame indicates usable application initialization. The full overlay is not replayed on ordinary client navigation. Existing 8-second CSS failure/scroll-release fallback, no-JavaScript fallback, failed-image handling, reduced motion, print exclusion and backend-protected route guards remain. This does not perform or replace external browser verification.

## Evidence-based performance work

Baseline inspection identified an all-icons Lucide namespace import (about 470 KB production icon chunk), eagerly preloaded original brand PNGs (about 1.27 MB), globally evaluated closed search UI, remote render-blocking font CSS, and hero content hidden until JavaScript animation startup. Development additionally transfers roughly 13 MB of unbundled modules and tooling; it cannot represent optimized hosting performance.

Changes: explicit named icon registry; lazy closed search dialog; visible server-rendered hero text; proportionally resized transparent lossless-WebP brand derivatives (originals retained); same approved Inter/Space Grotesk Latin variable fonts hosted locally with their OFL licenses; critical font preloads; lazy footer logo and expanded screenshot image; concurrent session-request deduplication. Portfolio route splitting and existing WebP screenshot evidence remain intact. No PDF is requested during homepage loading.

Fingerprinted build assets and content-hashed font files have an immutable cache policy in the generated shared-hosting configuration. Private shells retain no-store. The local static preview models the same policy; nonversioned assets are not assigned a year-long lifetime. Hostinger compression/cache behavior has not been changed or verified. The preview measurements use uncompressed local HTTP.

### Measurement method and limitations

`node scripts/measure-phase24.mjs before-verified --production-only` captured the original shared-hosting artifact before edits. The same script/profiles captured the optimized artifact. Chromium/CDP: desktop 1440×900, 10 Mbps, 20ms latency, normal CPU; mobile 390×844, 1.6 Mbps, 150ms latency, 4× CPU throttle. Cold browser cache was cleared, then the same context revisited warm. A real PHP anonymous session endpoint was used. The observation window includes initial hydration plus 1.6 seconds and a search interaction.

Measurements are laboratory samples, not field Core Web Vitals or statistical guarantees. The script's long-task blocking sum is not Lighthouse TBT; sampled Event Timing is not a verified field INP. LCP can identify an underlying SSR element before loader dismissal, so readiness is reported separately. Repeated mobile samples showed variable layout shift; critical local fonts were then explicitly preloaded and the final artifact remeasured. The final serial sample attributed most remaining shift to the existing aurora decoration and a very small loader completion adjustment, rather than establishing font swap as the sole cause. All intermediate samples remain in the private evidence directory rather than being discarded.

The final serial measurements below were collected after other browser suites finished. Prior optimized samples ranged from 3.7–4.22 seconds mobile cold LCP; cold mobile CLS varied up to 0.275 in intermediate runs, so consistent field layout stability is not established. The cold mobile LCP target remains unmet. Further public-route motion splitting, investigation of the existing aurora animation and tighter critical CSS are possible follow-ups requiring their own visual regression verification.

| Production lab profile | LCP before → final | FCP before → final | Hydration readiness before → final | CLS before → final |
| ---------------------- | ------------------ | ------------------ | ---------------------------------- | ------------------ |
| Desktop cold           | 2900 → 1420ms      | 1848 → 1420ms      | 2376 → 1325ms                      | 0.00119 → 0.00021  |
| Desktop warm           | 2604 → 640ms       | 1636 → 640ms       | 2249 → 278ms                       | 0.00021 → 0.00023  |
| Mobile cold, 4× CPU    | 9280 → 3700ms      | 7444 → 3700ms      | 13646 → 7514ms                     | 0.12265 → 0.01204  |
| Mobile warm, 4× CPU    | 14396 → 908ms      | 7132 → 908ms       | 12904 → 1737ms                     | 0 → 0.00142        |

Desktop cold transferred JS: 1,167,172 → 710,300 bytes; CSS: 111,738 → 112,858 bytes (small deliberate increase); images: 1,266,644 → 50,976 bytes. Warm final JS transfer was 415 bytes and CSS/images zero from the browser cache, compared with the baseline artifact's absent immutable headers. Resource entries 49 → 45; concurrent session initialization requests 2 → 1 on desktop; homepage PDF requests zero in every sample. Throttled mobile observed long-task blocking sum 1563 → 583ms cold; warm 87 → 147ms, so warm blocking did not improve in this sample. Final sampled interactions were below the observer's recorded threshold and cannot establish INP. Raw navigation/waterfall data: `performance-before-verified.json`, `performance-after-final-serial.json`; intermediate files are retained.

Development-mode measurements are separate and do not justify production claims. Baseline desktop cold hydration was 13.52s; a repeat during simultaneous QA/HMR was 16.11s, so development cold speed was not improved. Baseline warm 1.57s versus repeat 1.82s. Cold throttled mobile development timed out at 60 seconds both before and after; its warm hydration was approximately 19.14s versus 20.08s. The latter run included HMR during a font-link edit and is explicitly not a controlled before/after comparison. Large unbundled Vite/tooling transfer remains; optimized production artifacts show the resource reduction. No claim that localhost development matches production speed is made.

## Backend findings and preservation

Read-only owner health checks verified canonical APP_URL, database, migration checksums and the existing encryption vault. A sampled PDO initialization took 15.56ms. A missing-key EXPLAIN was optimized away, so it does not establish production query latency or justify a new index. No index/schema change was made. Existing authentication queries continue validating session, account, login identifier, business membership and authority. Password hashing strength was not reduced. Recovery continues enqueueing encrypted asynchronous mail rather than waiting on SMTP.

Before/after SHA-256 row snapshots matched for owner users, enrolled authenticators, recovery codes and trusted devices. Existing owner.php, owner-mail.php, backend.env and the portfolio PDF matched their prior protected-file snapshots. No owner session or trust was intentionally revoked. Anonymous test visits can create ordinary session/security-event records; this is not a database-wide byte-for-byte claim. No persistent database reset, fixture insertion or destructive cleanup occurred.

## SMTP and production limitations

Effective owner transport remains private capture (`spool`); the mailbox password is not configured. Hostinger authentication, registration alias acceptance, mailbox receipt and received From/Reply-To/SPF/DKIM/DMARC remain unverified. No SMTP credential was requested in conversation or replaced. See the existing email configuration guide for the private setup. Production deployment and the complete platform remain unapproved.

## Review artifacts and modified files

All browser screenshots, recordings, waterfall JSON, process diagnostics and preservation snapshots are outside the repository under `%LOCALAPPDATA%/BlitzElements/foundation/phase24` and `phase24-after`; original baseline visual captures remain under `phase23-before` / `phase23-after`. Deployment packaging excludes these locations and includes no QA recordings or private environment files.

Changes for this phase: `vite.config.ts`, `package.json`, `backend/bin/dev-router.php` (local routing only), `scripts/dev-foundation.ps1`, shared-hosting packaging/preview scripts, Logo/Navbar, ApplicationLoader/styles, Icon registry, PublicLayout, AuthPages submission guard, shared auth transport/API/public-session modules, root font links, homepage Hero, screenshot dialog lazy image, new optimized branding/font assets/licenses and the Phase 2.4 QA scripts/tests. Pre-existing Phase 2.3 changes and the owner deletion of `logo-white2.png` were retained.

Recommended owner URL: **http://localhost:3001/login**. Dashboards: `/admin/internal` and `/admin/products`. Use existing credentials and enrolled authenticator/trusted-device policy. Do not activate test fixtures in the owner database. Manual owner acceptance is still required; isolated browser logins do not prove possession of the owner's private authenticator.

## Executed checks

| Command / suite                                                  | Actual result                                                                                                                                                                                                |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm test`                                                       | 14 frontend tests passed, including new in-flight deduplication, bounded CSRF retry, no replay of sensitive mutations and safe HTTP/network error cases                                                      |
| `npm run typecheck`                                              | Passed                                                                                                                                                                                                       |
| `npm run lint`                                                   | Zero errors; seven existing Fast Refresh export warnings                                                                                                                                                     |
| `php backend/tests/run.php`                                      | 220 PHP checks passed                                                                                                                                                                                        |
| `node scripts/test-backend-http.mjs`                             | 19 real PHP HTTP checks passed, including origin/CSRF and sanitized unavailable database; no connected database claimed by this suite                                                                        |
| `npm run test:foundation`                                        | 23 MariaDB migration/preservation checks, 158 authentication assertions, 48 additional negative/security assertions and six concurrency groups / 16 PHP workers passed                                       |
| `npm run test:phase2`                                            | 51 real MariaDB administration/authorization assertions passed                                                                                                                                               |
| `php backend/tests/phase21.php --isolated-data-approved`         | 126 real MariaDB trusted-device/assurance/persistence/invalidation assertions passed                                                                                                                         |
| `node scripts/test-phase21-browser.mjs`                          | 82 real browser assertions passed: both admins, activation, enrollment, recovery codes, trust, Remember Me and navigation                                                                                    |
| `node scripts/test-phase21-restart.mjs`                          | Five browser-process restart, persistent-session and forget-device checks passed                                                                                                                             |
| `node scripts/test-phase2-browser.mjs`                           | 68 real administration/browser/security/responsive assertions passed                                                                                                                                         |
| `node scripts/test-phase2-recovery.mjs`                          | Eight real browser password change/recovery/persistence groups passed on isolated accounts                                                                                                                   |
| `node scripts/test-phase21-subscriber-navigation.mjs`            | 12 subscriber destinations/mobile/cookie-isolation checks passed                                                                                                                                             |
| `node scripts/test-phase24-branding.mjs`                         | 302 responsive/branding/loader/failure/print/admin-browser checks passed; all eight requested widths                                                                                                         |
| `node scripts/capture-phase24-public.mjs`                        | 24 horizontal-header/image/no-overflow checks passed across eight widths                                                                                                                                     |
| `node scripts/test-phase24-reliability.mjs`                      | 24 origin/error/recording checks passed; localhost and 127.0.0.1 on 3000/3001/8080/8081/8083                                                                                                                 |
| `node scripts/test-phase24-stale-session.mjs`                    | Real stale cookie/token rejection and one retry passed; mandatory second factor and pre-auth admin denial retained                                                                                           |
| `node scripts/test-phase22-loader.mjs`                           | Three route-persistence/reload/direct-portfolio checks passed                                                                                                                                                |
| `npm run test:portfolio`                                         | Passed on final shared-hosting artifact: project routes, galleries, dialogs, animations, responsive layout and PDF checks; PDF preservation independently hash-verified                                      |
| `composer --working-dir=backend audit`                           | No vulnerability advisories found                                                                                                                                                                            |
| `npm run build`                                                  | Standard production build passed                                                                                                                                                                             |
| `npm run build:shared-hosting`                                   | Passed; 49 public pages and nonpersonalized application shell packaged                                                                                                                                       |
| `npm run test:shared-hosting`                                    | Passed: 49 public routes twice, 26 shells twice, six redirects, seven 404s, three API exclusions, seven private-path denials and 101 assets; added immutable/public versus no-store/private cache assertions |
| `npm run package:deployment`                                     | Passed safe candidate/package checks; no deployment                                                                                                                                                          |
| `node scripts/test-phase24-production.mjs http://127.0.0.1:4173` | Actual standard build served with local Wrangler: 49 public routes, 26 nonpersonalized application routes and five 404s passed; temporary preview exited normally afterward                                  |

One historical command was also executed and failed: `node scripts/smoke-routes.mjs http://127.0.0.1:4173`. Its first obsolete expectation requires a literal SSR `/login` link, while Phase 2.1 intentionally prerenders a neutral session-resolution placeholder. That script also contains Phase 0 disabled-login/task-table expectations. It was left unchanged, not reported as passing; the current standard-production check verifies the current neutral SSR contract separately. npm reports an existing unknown `min-release-age` configuration warning; it did not prevent successful builds/tests.

Chromium was exercised. Firefox and WebKit launch attempts failed because usable engine installations were unavailable; no compatibility pass is claimed for them. Failed decorative-image testing initially also aborted Vite's JavaScript asset wrapper; the test was corrected to abort image requests only and rerun successfully. The independent JavaScript/hydration failure case still verifies the eight-second CSS fallback.

Visual evidence in `phase24-after`: `header-390.png`, `header-1440.png`, `homepage-390.png`, `homepage-1440.png`, `loader-390.png`, `loader-1440.png`, `login-390.png`, `login-1440.png`, `footer-390.png`, `footer-1440.png`, `internal_admin-390.png`, `internal_admin-1440.png`, `products_admin-390.png`, `products_admin-1440.png`, and `ignition-desktop.webm`. Additional desktop/mobile slow-script recordings: `phase24/ignition-390.webm` and `phase24/ignition-1440.webm`. Loader screenshots intentionally hold script readiness to show the composition; this is test instrumentation, not a shipping delay. Auth screenshots mask password/code fields; no enrollment QR/recovery secrets are captured by this phase's branding suite. Rendered desktop/mobile loader and horizontal header captures were visually inspected.

The last owner health check passed; canonical frontend, PHP, MariaDB and the existing capture worker remain available. One eight-request unthrottled local frontend-proxy sample ranged 48–2328ms (mean 356ms), showing development/server scheduling variation; no claim of uniformly fast API response or production database latency is made. Exact local URLs and configuration selectors above remain authoritative. Remaining blockers: owner manual acceptance, missing SMTP credentials/receipt evidence, untested additional browsers, cold mobile LCP target and variable intermediate layout shift. No production readiness or Phase 3 completion is claimed.
