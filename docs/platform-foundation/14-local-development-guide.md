> Ordinary development is now documented in [the portable development guide](../local-development.md). The profile/PHP/XAMPP instructions below are historical only.

# Local Development Guide

Current instructions: [final Phase 3 manual](phase-03/final-manual.md) and
[implementation report](phase-03/final-report.md). Ordinary `npm run dev` uses
`blitz-new-dev-testing`, migrations 001-019, the native TypeScript server and its
supervised worker at http://localhost:3001. No temporary profile switch is required.
Startup never applies migrations. Personal credential entry and inbox receipt are
owner-only acceptance checks. The PHP/port instructions below are historical notes.

## Current owner runtime — Phase 2

Use one frontend URL: **http://localhost:3001/login**. Backend: http://127.0.0.1:8083 (diagnostic session endpoint /api/v1/auth/session). Persistent database: **blitz-new-dev-testing**. Private runtime is foundation/owner.php, not the old dev.php. Existing databases remain preserved. The 127.0.0.1 frontend alias redirects to localhost; do not browse the backend as the frontend.

The two requested administrative identities exist with the initial credentials supplied by the owner. No passwords are repeated in documentation. They are independently assigned internal_admin/products_admin roles and remain ready for the owner's authenticator enrollment. Both contacts are labelled development provisioning; real mailbox ownership is unverified.

Login with the supplied initial credential → Set up authenticator → scan the QR in your own authenticator (or enter its setup key) → verify the current code → save recovery codes privately → continue. Internal dashboard: /admin/internal. Products dashboard: /admin/products. Subsequent logins require TOTP or a saved single-use recovery code. Security settings: /account/security. Confirm identity there before sensitive administrative actions. New passwords must meet the existing stronger password length policy.

Forgot password uses the authorized login identifier. Until SMTP is privately configured, the worker captures its branded message in `%LOCALAPPDATA%/BlitzElements/foundation/owner/mail`. Open the recipient's matching JSON privately and follow its link locally. Never paste captured links into chat/logs. A reset invalidates existing sessions and retains MFA. Local capture does not prove actual mailbox ownership.

```powershell
powershell -NoProfile -File scripts/stop-foundation.ps1
powershell -NoProfile -File scripts/start-foundation.ps1
```

Startup verifies existing migrations/key/origin and launches loopback frontend, PHP and local mail worker. It never seeds or resets. Stop checks command-line identity and process creation time for recorded processes. Password changes/MFA/settings live in MariaDB/private key storage and survive restart. Keep owner.php and its MFA key backed up privately.

Explicit setup: owner-local.php --initialize-owner-db inspects/adopts only the named owner DB; nonempty unrelated data is refused. owner-seed.php --seed-local-admins accepts a private JSON mapping of role to initial credential through STDIN. Do not put credentials into source/CLI flags. It validates the exact Windows/local owner database and skips existing identities without changing password/MFA/settings; it refuses mismatched existing roles. Neither command is run during startup, and both are excluded from deployment packages.

Isolated tests use **blitz_foundation_phase2_test**, frontend localhost:3002 and a separately selected free loopback PHP port. Never use that URL as the owner's persistent development environment. Test configuration is phase2-test.php with explicit isolation/write markers; test loading refuses production and owner DB targets. No destructive fixture cleanup is provided. Phase 1 regression redirection requires BLITZ_PHASE2_REGRESSION=1 and never migrates the previous Phase 1 databases.

The isolated browser servers were stopped at completion to leave one clear owner URL. To reproduce browser tests, use two terminals from the repository (60973 was the verified free test backend port; select another available port and match both terminals if occupied):

```powershell
# Test backend terminal
$env:BLITZ_FOUNDATION_LOCAL = '1'
$env:BLITZ_CONFIG_FILE = Join-Path $env:LOCALAPPDATA 'BlitzElements/foundation/phase2-test.php'
php -S 127.0.0.1:60973 -t backend/public backend/bin/dev-router.php

# Separate test frontend terminal
$env:BLITZ_LOCAL_PHP_PORT = '60973'
npm run dev -- --host 127.0.0.1 --port 3002 --strictPort
```

Commands: npm run test:phase2; npm run test:phase2:browser; php backend/tests/phase2-more.php --isolated-data-approved; node scripts/test-phase2-recovery.mjs. The backend phase2 test creates fresh private browser credentials; run it before browser tests. Supplement with applicable Phase 1 tests redirected to the new isolated schema, PHP/HTTP/frontend checks, typecheck/lint, Composer audit, both builds and portfolio regression. Do not run old fixture suites against the owner DB.

See email-configuration-guide.md for optional owner-mail.php and real SMTP verification. See phase-01-login-correction-report.md for exact CSRF reproduction. Redacted screenshots: private foundation/phase2-screenshots.

## Historical Phase 1 instructions (superseded for owner runtime)

Phase 1 frontend: http://localhost:3001 . Login: http://localhost:3001/login . PHP diagnostic session: http://127.0.0.1:8083/api/v1/auth/session . Use localhost in the browser for correct Origin/cookies. The separate Phase 0 processes/configuration were not repurposed.

Private files live under `%LOCALAPPDATA%/BlitzElements/foundation/`: dev.php, test.php and legacy.php plus per-schema sessions/mail/uploads/logs. Current Windows ACLs restrict this storage to the developer and SYSTEM. Never share these files, captured mail or browser-accounts.json. Root .env is not a PHP configuration loader.

The three isolated schemas are already initialized. `php backend/bin/foundation-local.php --create-isolated` provisions only named new local schemas and refuses unrelated existing data. Existing owned configs are verified, not silently remigrated. Do not reset blitz_dev_test. XAMPP's corrupt mysql.db index prevented GRANT; no system repair was attempted. Local operation uses the constrained Windows-only exception; production requires normal least-privilege credentials.

Start/stop from the repository:

```powershell
powershell -NoProfile -File scripts/stop-foundation.ps1
powershell -NoProfile -File scripts/start-foundation.ps1
```

Startup uses existing dev.php, validates database/migration/origin/MFA-key health and refuses occupied ports. Stop checks recorded process command line and creation time. It leaves MariaDB and separate Phase 0 processes alone. Use default ports; changing frontend origin requires deliberate private config changes, never removing CSRF.

For manual verification, create a new invitation and choose your own password in the browser:

```powershell
$env:BLITZ_FOUNDATION_LOCAL = '1'
$env:BLITZ_CONFIG_FILE = Join-Path $env:LOCALAPPDATA 'BlitzElements/foundation/dev.php'
php backend/bin/foundation-provision.php --allow-write --role main_owner --name 'Local Reviewer' --contact-email 'review-owner@example.invalid' --business-name 'Local Review Business'
```

Only nonsecret user/business/invitation/login identifiers are printed. In File Explorer open the newest matching recipient JSON in the private dev/mail folder, then open its activation link locally. Do not paste the link into chat/logs. Set your own passphrase, sign in, enroll your own authenticator and save one-time displayed recovery codes privately. No default/shared password exists.

For co_owner, manager or staff, provide --business-id using the returned business ID, a distinct --contact-email and --name. The returned synthetic identifier is the login, not the delivery address. For internal_admin/products_admin omit business fields and use separate local contact identities. Example.invalid mail is captured locally, never sent externally. All six roles require MFA.

Repeated identical provisioning retains the existing invitation; --request-id distinguishes deliberate separate requests. --resend INVITATION_ID replaces the pending token and delivers again; --revoke INVITATION_ID cancels it. No Main Owner reassignment endpoint exists. Do not use old local-setup.php or legacy console admin bootstrap for new foundation roles.

Future real admin@blitzelement.com/products@blitzelement.com provisioning requires an approved host operator, separately approved role, verified approved contact ownership, secure SMTP invitation activation and MFA before access. No real administrative address was provisioned during testing. Never pass passwords in CLI arguments/seeds.

Configuration: APP_ENV/APP_URL/DB_*, private SESSION_PATH, MAIL_TRANSPORT plus private spool or TLS SMTP settings, and MFA_ENCRYPTION_KEY (base64 32 random bytes). Generate keys directly into a private secret store, never reports. Session idle/absolute defaults are 1800/43200 seconds. SMTP recovery requires private scheduled `php backend/bin/recovery-worker.php` at least once per minute; local spool requires no worker.

Tests: npm run test:foundation; npm run test:backend; npm test; npm run typecheck; npm run lint. Fresh browser fixtures: `php backend/tests/foundation-browser-fixtures.php --isolated-data-approved`, then `npm run test:foundation:browser`. Browser credentials are temporary private test data; manual reviewers should create new invitations. Redacted screenshots are under the private foundation/screenshots folder, at 1440px desktop and 390px mobile.

## Phase 2.1 owner workflow

Canonical URL remains http://localhost:3001/login; PHP remains http://127.0.0.1:8083; owner database is `blitz-new-dev-testing`. Start/stop using `powershell -NoProfile -File scripts/start-foundation.ps1` and `scripts/stop-foundation.ps1`; processes are loopback-only, hidden, identity-checked and startup waits for readiness. No automatic seed or migration occurs. Existing passwords/MFA/recovery records were preserved. Login with existing credentials; optionally Remember Me. Fresh MFA can establish seven-day administrative trust. Ordinary logout retains trust, while Security at `/account/security#trusted-devices` provides rename/remove/all/signout options after fresh reauthentication. Public pages then show Dashboard with the server-authorized destination. An MFA-incomplete login resumes verification, never an admin page. SMTP setup is in [email configuration](email-configuration-guide.md); enter only the real mailbox password privately, never in conversation. Automated fixtures use the separate Phase 2 database/frontend on 3002 and never the owner database. See the refinement report for private screenshot locations and ordered test commands.

## Phase 2.2 owner environment and UI

Use http://localhost:3001 and the same existing credentials/authenticator. Header Login/Dashboard now uses the former demo button style, passwords have independent eye controls, and account menus offer existing profile/security/device/logout actions. The actual full logo appears on approved white rectangles in dark branding areas. Native card strips apply only below 640px. The document loader reflects hydration and has a CSS failure fallback; it does not replace an external security challenge.

`start-foundation.ps1` also selects the optional private `backend.env` beside existing owner.php/owner-mail.php. These files and all stored keys/credentials are preserved. See [environment configuration](environment-configuration-guide.md) for every supported field and precedence, and [SMTP setup](email-configuration-guide.md) for exact mailbox/sender and worker instructions. Do not place backend secrets in repository/Vite environment files. Restart owner services after edits so the long-running worker picks them up. Phase 3 remains unstarted.

# Phase 2.4 canonical entry

Use **http://localhost:3001/login** for owner testing. Run `npm run dev` from the project root: the guarded launcher reuses the current healthy owner services or starts the existing private foundation runtime. `npm run preview:php` now uses the same guarded launcher; it no longer creates an unconfigured backend on 8081. PHP remains http://127.0.0.1:8083 and the owner database remains `blitz-new-dev-testing`. The existing private mail worker is unchanged.

Existing Vites belonging to this project on 3000/8080/8081 redirect document requests to 3001. They are not separate authentication environments. Alternate-origin POST requests are deliberately rejected rather than redirected. A backend-only HTML visit on owner PHP 8083 also canonicalizes; API clients must use the supported same-origin frontend proxy. No wildcard origins are authorized. Do not stop unrelated projects to free a port. See [the verified inventory and diagnosis](phase-02.4-final-reliability-and-performance-report.md).

The explicitly configured 3002 browser-test frontend and its isolated PHP target use `blitz_foundation_phase2_test`, never owner credentials/configuration. Do not run fixture setup against the owner database. Development module transfer is substantially larger than production output; use the separate performance profiles in the Phase 2.4 report when comparing responsiveness.
