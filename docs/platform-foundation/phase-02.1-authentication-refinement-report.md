# Phase 2.1 authentication refinement checkpoint

Implemented locally on `foundation/security-audit`. Nothing committed, pushed or deployed. Phase 3 has not started. This report supersedes earlier descriptions of static Login navigation and mandatory authenticator entry on every password login.

The application changes are implemented and tested with real PHP/MariaDB and Chromium. **Real SMTP authentication, alias acceptance, mailbox delivery and received headers remain externally blocked** by the missing private mailbox password and recipient confirmation. No real mail was sent during this checkpoint. This is not a claim of production readiness or completed SMTP acceptance.

## Local verification

- Login: http://localhost:3001/login
- Internal Administration: http://localhost:3001/admin/internal
- Products Administration: http://localhost:3001/admin/products
- Personal Security / Trusted Devices: http://localhost:3001/account/security#trusted-devices
- PHP: http://127.0.0.1:8083 (use the frontend for browser authentication).
- Persistent owner database: `blitz-new-dev-testing`.
- Destructive/fixture tests: `blitz_foundation_phase2_test`, frontend http://localhost:3002 with a separate loopback PHP process.

Owner users, encrypted MFA records and recovery-code records were compared against private pre-change SHA-256 snapshots and matched exactly. No owner login password, authenticator or recovery code was overwritten. No previous development database was reset or migrated. Fixture identities are restricted to the isolated Phase 2 database.

## Public session navigation

`Destination::resolve` is the server destination resolver for all six roles. Administrators resolve to their existing administration routes; subscribers retain `/account/verify/{role}`. Pending owners retain their restricted verification destination until Phase 3 introduces onboarding. The frontend accepts only known internal destinations returned with authoritative context.

`public-session.ts`, `SessionNavigationLink` and AccountMenu share a client-side session observation service. Prerendering contains only a neutral Account state, never identity, CSRF state or an administrative destination. After hydration, anonymous visitors see Login, active sessions see Dashboard, and incomplete authentication shows Continue sign-in. Desktop and mobile navigation, including portfolio pages, use the same service.

`/login` validates the existing session before displaying a form. Active sessions redirect without rotation; incomplete sessions resume MFA. Focus, pageshow, visibility changes and a bounded visible-tab check refresh authority. BroadcastChannel messages contain only the literal `session-changed`, never identity or credentials. Generation tracking and aborted superseded requests prevent stale responses from overwriting newer session state. Observational session checks do not update database activity timestamps, so background polling cannot keep an inactive session alive indefinitely. Protected actions still validate current database authority independently.

## Session persistence and device trust

| Policy                     | Default inactivity | Absolute duration | Browser cookie |
| -------------------------- | -----------------: | ----------------: | -------------- |
| Normal session             |         30 minutes |          12 hours | Session cookie |
| Remember Me, subscriber    |             7 days |           30 days | Fixed expiry   |
| Remember Me, administrator |           12 hours |            7 days | Fixed expiry   |

Remember Me is a boolean login choice carried through restricted authentication. Persistence is established only after authentication completes. Server registry revocation, account/membership status and absolute expiry remain authoritative. Browser settings that restore session cookies are outside application control; server expiry still applies.

Device trust has a separate fixed lifetime: subscriber 30 days, administrator 7 days. Administrator exemptions default **disabled in production** unless explicitly enabled. All durations are configurable. Trust requires a successfully verified fresh TOTP; a recovery code cannot create trust. Enrollment remains mandatory for every role.

A device cookie contains a random selector and 256-bit random secret. The database stores only its SHA-256 hash. Cookies are HttpOnly, SameSite=Lax, scoped to `/api/v1`, and Secure in production. Development cookie names incorporate the application origin, database and login identifier, preserving the existing local application collision protection. Cookies are not port-scoped by browsers: distinct names prevent accidental collisions, not malicious applications on the same host. Keep local services loopback-only; production must use isolated trusted origins.

Trust binds user, login identifier, membership, platform role, business role and account credential version. IP address and browser/OS information are descriptive only. Successful consumption locks the row and rotates the secret without extending expiry. Concurrent consumption of an old credential admits one request; another falls back to MFA.

Assurance distinguishes `password`, `password+mfa` and `password+trusted_device`. A trusted login has no fresh MFA timestamp and cannot pass the five-minute recent-MFA gate. Sensitive administration, passwords, recovery codes, MFA changes and trust management retain that gate. Recovery codes remain single-use alternative factors, never persistent browser credentials.

Trusted Devices lists safe personal metadata, status, creation/use/expiry and a browser indicator. Users can rename, remove one/all, remove and terminate associated sessions, or sign out and forget this browser. Ordinary logout preserves trust. Removing trust alone preserves active sessions; subsequent login requires MFA. Session revocation and trust revocation are clearly separate. Sign out all devices terminates all current account sessions without implicitly renewing or removing trust.

Password replacement/recovery, MFA replacement, suspension and relevant identifier, membership, business, role or platform-permission changes revoke trust server-side. Restoration does not restore revoked credentials. Database observation triggers audit revocation and invalidate associated sessions for containment/security changes. Ordinary owner removal and expiry do not automatically terminate independent active sessions.

## Database and implementation files

Forward-only migrations applied to the owner and isolated Phase 2 databases:

- `011_remember_and_trusted_devices.sql`: `be_trusted_devices`, `be_session_policy`, foreign keys/indexes/status checks and security-change observation triggers.
- `012_trust_authority_invalidation.sql`: platform permission/role lifecycle invalidation and associated-session containment.

Existing migrations and protected records were preserved. The migrator allows only narrowly identified non-destructive AFTER DELETE observation triggers; destructive trigger bodies and destructive statements remain rejected. MariaDB DDL is not transactionally reversible. Back up schema/data before a future release; use reviewed forward recovery, never reset a database to roll back this feature.

Backend changes are in CentralAuth, TrustedDevices, Session, Destination, CentralApplication, Config, Mail and Migrator. Frontend changes are in AuthLayout/AuthPages, public-session, central-auth, SessionNavigationLink, AccountMenu and Navbar. The administration shell was preserved; its assurance label now reflects a trusted login accurately. Development startup now waits for an anonymous session/CSRF response before announcing readiness. The owner-only SMTP probe is excluded from deployment packaging; tests and private configuration are not packaged.

Additional endpoints (existing CSRF/origin protection applies to POST):

| Method/path under `/api/v1`     | Authorization and input                                                                                              | Output                                                   |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| POST `/auth/login`              | Identifier/password; optional boolean `rememberMe`                                                                   | Authentication stage and allowlisted destination         |
| POST `/auth/mfa/verify`         | Restricted session, valid factor; optional boolean `trustDevice`                                                     | Existing context and one-time enrollment recovery codes  |
| GET `/auth/session`             | Current server session; no-store                                                                                     | Stage, CSRF; active context only, applicable trust days  |
| GET `/account/security`         | Active application session                                                                                           | Existing security data plus redacted trusted-device list |
| POST `/account/trusted-devices` | Active session and recent MFA; `deviceId` or `all`, action `rename`, `remove`, `remove_and_signout`; name for rename | Safe action message                                      |
| POST `/auth/logout-forget`      | Current restricted/active session                                                                                    | Logout result; current contextual trust revoked          |
| POST `/account/sessions/revoke` | Recent MFA; existing session ID, `others`, or `all`                                                                  | Session revocation result                                |

Missing/invalid context is denied; wrong device ownership is 404, invalid input 422, missing recent assurance 403. Login/MFA/recovery throttles remain in effect. No endpoint returns credential hashes, device secrets or raw session tokens.

## Authentication design

The existing official logo and brand palette are reused in one split-screen AuthLayout. Desktop uses navy branding at 45% and a restrained form panel at 55%; mobile uses a compact logo header. Login, activation, password creation/reset, recovery confirmation, enrollment and challenge share it. Password-manager autocomplete, pasting, visibility controls, CSRF readiness and fragment-token removal remain intact. Trust guidance displays the actual configured duration; recovery codes are a separately selected alternative. Manual enrollment keys are collapsed by default.

Private redacted screenshots are under `%LOCALAPPDATA%/BlitzElements/foundation/phase21-screenshots/`: `login-1440.png`, `login-390.png`, `forgot-1440.png`, `forgot-390.png`, `mfa-enrollment-internal_admin.png`, `mfa-challenge-products_admin.png`, `mfa-mobile.png`, `reset-password.png`, `recovery-confirmation.png`, and `trusted-devices-products_admin.png`, and `trusted-devices-mobile.png` and `trusted-devices-desktop.png`. Enrollment QR/manual secrets, codes, passwords and token URLs are masked or removed. These are actual rendered browser captures, not mockups.

## Test evidence

| Check                                               | Result                                                                                  |
| --------------------------------------------------- | --------------------------------------------------------------------------------------- |
| PHP unit/security                                   | 220 checks; 19 HTTP checks                                                              |
| PHP syntax                                          | 65 application/CLI/test files                                                           |
| Existing centralized MariaDB authentication         | 158 + 48 assertions                                                                     |
| Existing administration / additional database tests | 51 + 10 assertions                                                                      |
| Existing concurrency                                | 6 groups, 16 independent workers                                                        |
| New trust/persistence/MFA assurance MariaDB suite   | 126 assertions, six roles                                                               |
| New negative trust tests                            | 17 checks, including two-worker credential race                                         |
| Existing administration browser suite               | 68 assertions                                                                           |
| Existing password change/recovery browser suite     | 8 groups                                                                                |
| New authentication/navigation browser suite         | 82 assertions                                                                           |
| Actual Chromium process restart / forget browser    | 5 checks                                                                                |
| Subscriber public/mobile/cookie navigation          | 12 checks                                                                               |
| Additional MFA viewport checks                      | 8 widths                                                                                |
| Frontend tests / TypeScript                         | 13 tests / passed                                                                       |
| ESLint                                              | Passed; seven existing component-export warnings                                        |
| Composer audit                                      | No advisories reported                                                                  |
| Standard / shared-hosting builds                    | Passed                                                                                  |
| Deployment / static artifact verification           | Passed; local exceptions and owner probe excluded                                       |
| Public/portfolio regression                         | Passed, including eight project routes and PDF checks                                   |
| Owner HTTP containment                              | 17 checks                                                                               |
| SMTP                                                | Port 465 TLS certificate validation/greeting passed; authentication and receipt blocked |

Login/recovery layouts were checked at 1920, 1440, 1280, 1024, 768, 430, 390 and 360 pixels. Existing admin responsive checks passed. This is not an independent accessibility or penetration-test certification, and no future product isolation is claimed.

Repeat isolated fixtures with `php backend/tests/phase2.php --isolated-data-approved` and `php backend/tests/phase21.php --isolated-data-approved`. The latter writes a private browser fixture manifest; run `node scripts/test-phase21-browser.mjs`, then restart/negative tests. Do not rerun an already-consumed invitation manifest: create a new isolated run first. `trust-negative.php` deliberately mutates only its own isolated fixture factors and must run after browser authentication tests. Existing regression suites use `BLITZ_PHASE2_REGRESSION=1` to select the authorized Phase 2 database; do not run old database migration/reset commands. Browser suite origins use the separate test frontend on 3002, never the owner database.

## Remaining acceptance items

The owner must enter only the actual mailbox password in the private template, then authenticated SMTP and recipient receipt/header checks can proceed as described in `email-configuration-guide.md`. Real recovery emails for both owner accounts remain unverified. Do not change owner passwords merely to test mail delivery. Production needs approved privileged-trust policy, independent security review, least-privilege database credentials, protected PHP session storage, operational mail delivery, key custody, audit retention and a separate release decision.

Manually verify the owner workflow using the existing passwords and authenticator: visit Login, optionally Remember Me, complete fresh MFA and optionally trust the browser, then visit the public website and Dashboard. Logout preserves trust; a later password login can use it. Use Security to confirm identity before changing/revoking trust. The phase stops here with no purchase, onboarding, product, payment or investigation implementation.
