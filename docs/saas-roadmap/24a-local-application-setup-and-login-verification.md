# Phase 3B local application setup and real login acceptance

Date: 2026-12-09. **Actual browser login against PHP + XAMPP MariaDB passed.** Frontend/backend remain running for owner confirmation. The SaaS roadmap is paused; Phase 4 has not started. No commit, push, merge, deployment, production connection, system-table repair, user/grant change or live provider transaction occurred.

## Configuration architecture and files

PHP bootstrap is `backend/public/index.php` -> `backend/bootstrap.php` -> `Application::run()`. `Config::load()` loads the PHP array identified by BLITZ_CONFIG_FILE (or the existing ignored backend/config/private.php fallback), then supported process environment overrides. It does **not** parse root .env, .env.local or backend/.env. The root .env and its existing values were preserved without copying them into PHP or frontend secrets.

Actual private files, outside repository/Git/deployment output:

| File/directory | Absolute location |
|---|---|
| Runtime PHP configuration | `C:\Users\Aashish Risal\AppData\Local\BlitzElements\local-runtime\runtime.php` |
| Login credentials | `C:\Users\Aashish Risal\AppData\Local\BlitzElements\local-runtime\login-credentials.json` |
| Running process/URL record | `C:\Users\Aashish Risal\AppData\Local\BlitzElements\local-runtime\servers.json` |
| Browser acceptance results | `C:\Users\Aashish Risal\AppData\Local\BlitzElements\local-runtime\browser-verification.json` |
| Sessions, mail, uploads, logs | Corresponding subdirectories under the same local-runtime directory |
| Process logs | `php.stdout.log`, `php.stderr.log`, `vite.stdout.log`, `vite.stderr.log` under local-runtime |

Windows ACL verified for credentials: current developer account and SYSTEM only. No password/token/hash is printed in tracked documentation or command reports. Conflicting generated runtime.php is backed up to a timestamped sibling before replacement; root .env and existing runtime fallback configuration are never overwritten. Existing backend/config/private.php was absent. No unnecessary .env.local/backend.env was created.

`public/api-config.js` remains public routing only (`/api/v1`). Product/site branding remains in existing source, not an invented APP_NAME variable. Existing root environment template now explains its legacy server-binding names. Backend template documents supported PHP process names and session defaults. No Laravel-style configuration system was introduced.

## Complete sanitized generated runtime example

This represents local-only configuration, not a production template. The empty DB password is the explicit owner-authorized local XAMPP setting. No application secret is required by this filesystem-session implementation; PHP generates cryptographically random session/CSRF/token values as needed. Do not invent or reuse the unused Node AUTH_SECRET for PHP.

```php
<?php
return [
    'LOCAL_XAMPP_RUNTIME' => '1',
    'APP_ENV' => 'development',
    'APP_URL' => 'http://localhost:3000',
    'APP_TIMEZONE' => 'UTC',
    'DB_HOST' => '127.0.0.1',
    'DB_PORT' => '3306',
    'DB_NAME' => 'blitz_dev_test',
    'DB_USERNAME' => 'root',
    'DB_PASSWORD' => '',
    'DB_TLS_CA' => '',
    'SESSION_PATH' => '<private local-runtime>/sessions',
    'SESSION_IDLE_SECONDS' => '1800',
    'SESSION_ABSOLUTE_SECONDS' => '43200',
    'UPLOAD_PATH' => '<private local-runtime>/uploads',
    'LOG_PATH' => '<private local-runtime>/logs',
    'MAIL_TRANSPORT' => 'spool',
    'MAIL_FROM' => 'local@blitz.test',
    'MAIL_SPOOL_PATH' => '<private local-runtime>/mail',
    'PAYMENT_PROVIDER' => '',
    'KHALTI_MODE' => '',
    'KHALTI_SECRET_KEY' => '',
    'WHATSAPP_VERIFY_TOKEN' => '',
    'WHATSAPP_APP_SECRET' => '',
    'WHATSAPP_ACCESS_TOKEN' => '',
    'WHATSAPP_PHONE_ID' => '',
];
```

Supported but unused SMTP keys: MAIL_HOST, MAIL_PORT, MAIL_USERNAME, MAIL_PASSWORD, MAIL_ENCRYPTION. They are not required or configured for spool transport. DB charset is fixed to utf8mb4 by Database, not a DB_CHARSET variable. Cookie name/path/HttpOnly/SameSite/Secure are derived by Session, not environment knobs. API errors remain sanitized with display_errors=0; there is no supported APP_DEBUG key. No OpenAI/AI config loader or provider exists, so no AI keys were invented. LOG_PATH reserves private storage; PHP built-in server logging is captured to the private process log files. Runtime APP_TIMEZONE/DB/session timestamps retain existing UTC behavior; demonstration business display timezone is Asia/Kathmandu.

Startup sets these supported local control variables only in its process/children:

- BLITZ_CONFIG_FILE: exact private runtime.php path.
- BLITZ_LOCAL_RUNTIME=1: explicit runtime exception opt-in. Also requires private LOCAL_XAMPP_RUNTIME=1, Windows CLI/CLI-server, development environment and the exact authorized database tuple. Without these, blank password remains invalid.
- BLITZ_LOCAL_PHP_PORT=8082: consumed by Vite's development proxy; startup selects another free port if needed.

Runtime and test exceptions are separate. BLITZ_LOCAL_XAMPP_TEST is **not** used for the application. Config rejects local-runtime environment overrides that would change the approved tuple. Database independently verifies DATABASE(), CURRENT_USER(), VERSION(), port and XAMPP base/data paths before any application write. Production HTTPS, nonempty-password validation, session security, CSRF and authorization remain unchanged.

## Running application and communication

| Component | URL / process |
|---|---|
| Frontend/browser | `http://localhost:3000`, Node/Vite PID 34544 |
| Login | `http://localhost:3000/login` |
| Customer portal | `http://localhost:3000/portal` |
| PHP API backend | `http://127.0.0.1:8082`, PHP PID 35440 |
| Browser-facing API | `http://localhost:3000/api/v1` |
| XAMPP | Existing MariaDB on 127.0.0.1:3306; no second instance |

Port 8081 was occupied and left untouched. Both new servers bind to 127.0.0.1 only. Use localhost consistently in the browser; browsing the frontend through 127.0.0.1 changes Origin and correctly fails mutation CSRF validation against the configured APP_URL.

Vite proxies only regex `^/api(?:/|$)` to loopback PHP, preserving the browser Host/Origin and Set-Cookie with changeOrigin=false. The initial `/api` prefix also caught `/api-config.js`, causing a real 404; the precise proxy boundary fixes it. No production API target, credentialed wildcard CORS or cross-origin cookie configuration exists. PHP session cookie is host-only localhost, path /, HttpOnly, SameSite=Lax and Secure=false only for local HTTP. Login rotates ID; CSRF requires both exact Origin and current session token. Production still uses Secure/HTTPS.

## Start, stop and restart

From the project directory in PowerShell:

```powershell
# Automatically verifies schema, prepares private config/accounts and starts both:
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/start-local.ps1

# Stops only recorded project processes after command-line identity checks:
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/stop-local.ps1

# Restart:
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/stop-local.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/start-local.ps1
```

ExecutionPolicy applies to this command, not a global policy change. Startup reuses its validated credential record, never silently resets passwords or grants staff authority to a pre-existing preferred email. It refuses to start duplicates while recorded processes exist, selects free ports, creates hidden process windows, waits for a bounded curl.exe API health check and records new PIDs/URLs in servers.json. On startup failure it stops its own newly created processes. Stop/start was exercised; the final PIDs above are the healthy restarted pair. An initial health-poll implementation did not reliably report readiness and was replaced with bounded native curl polling plus delay on unsuccessful attempts; no auth safeguard was disabled. Inspect servers.json after subsequent restarts. Node/npm, Windows curl and Herd PHP/Composer dependencies were already available; no installation required.

Equivalent individual commands for the current configuration, using separate PowerShell terminals:

```powershell
# Backend terminal:
$env:BLITZ_LOCAL_RUNTIME = '1'
$env:BLITZ_CONFIG_FILE = Join-Path $env:LOCALAPPDATA 'BlitzElements/local-runtime/runtime.php'
& 'C:\Users\Aashish Risal\.config\herd\bin\php84\php.exe' -S 127.0.0.1:8082 -t backend/public backend/bin/dev-router.php

# Frontend terminal:
$env:BLITZ_LOCAL_PHP_PORT = '8082'
npm run dev -- --host 127.0.0.1 --port 3000 --strictPort
```

Ctrl+C stops individually foreground-started servers. Do not run these alongside the already-running managed pair. Backend direct URL is diagnostic; use frontend-origin login so CSRF, cookies and redirects agree.

## Schema and account provisioning

Verified MariaDB 10.4.32, root@localhost, blitz_dev_test and expected XAMPP base/data directories. `local-setup.php` checks exactly 33 expected tables, all three completed migration checksums, declared foreign keys/indexes, InnoDB/utf8mb4, four products and 29 features with exact intended mappings. No migration was pending or applied; no reset/truncate/delete or permission/system-table action occurred. No MariaDB permission corruption error occurred.

Created `customer@blitz.test` and `admin@blitz.test`. Passwords are separate cryptographically generated values stored only in the private credential JSON. Registration uses Identity::register and password_hash. Private spool verification mail is consumed through Identity::consume; verification is not disabled or bypassed. Both database rows are active and verified. Admin authority was provisioned exclusively through `console.php admin:bootstrap ... --allow-write`; customer has no platform-administrator row. Existing account emails would get a unique local suffix rather than password replacement or implicit elevation.

Owner-authorized customer demonstration: an explicitly audited local-development Task Manager grant, no order/payment/provider success, followed by actual Platform::setup to create Local Development Workspace. It expires after 30 days. Existing product setup/auth/membership logic was used; no Phase 4 attachment flow was added. No commercial products were activated. WhatsApp dashboard for this unlicensed customer is denied; portal correctly displays its development state and CRM/bundle planned states.

Private mail JSON contains local verification/recovery URLs and must stay private. It never sends SMTP or real customer mail. Khalti, WhatsApp and AI remain unconfigured/fail-closed. There are no invented success responses in runtime.

## Real browser acceptance results

`node scripts/verify-local-login.mjs` used Chromium against the running Vite proxy, actual PHP services and actual MariaDB rows. **No API interception, fixtures or mocked responses.** Twelve groups passed:

1. Public homepage and actual enabled login form load.
2. Incorrect customer credentials return 401.
3. Correct customer form submits to PHP and redirects to portal.
4. Session cookie rotates and has correct host-only/HttpOnly/Lax/local Secure flags.
5. Session/portal return real customer, four products, actual owner membership and Task Manager entitlement; no purchasable plans.
6. Browser refresh preserves session and real account profile data.
7. Customer admin API access returns 403.
8. Missing CSRF and foreign Origin mutations return 403 without profile changes.
9. Direct protected Task Manager URL and real summary API succeed.
10. Unfinished product cards remain unavailable; WhatsApp license-scoped dashboard API denies unauthorized use.
11. UI Sign out removes authenticated principal; session becomes anonymous; portal API returns 401 and protected navigation returns to login.
12. Staff checkbox login with the real admin account reaches admin page and authorized API returns 200/platform-staff session.

No uncaught page errors, failed requests or production API requests. Two browser console resource errors were expected 401 negative-auth responses. Dev Vite also prints its existing tsconfig-path plugin advisory, not an application failure. Initial verification attempts exposed proxy prefix routing and a test timing/navigation expectation: the test now waits for connected portal data and permits ERR_ABORTED only during the expected protected-route redirect while still requiring the final login URL. Those interrupted attempts are not claimed as complete passes; the final 12-group run passed.

## Regression checks and persistent-data safety

- TypeScript: pass. Frontend tests: 13 pass. Lint: zero errors and the seven existing Fast Refresh warnings.
- PHP unit/security checks: 103 pass, including runtime exception boundary/opt-in negatives. Local isolated HTTP checks: 19 pass (unreachable fake DB); no persistent-account mutation by those suites.
- Shared-hosting build passed (49 public pages/platform shell). Shared-hosting artifact checks passed (49 public routes twice, 14 shells twice, redirects, 84 assets/private-path assertions). Portfolio Chromium verification passed, artifacts in OS TEMP blitz-portfolio-7Bqerw; its temporary preview/browser closed and owner application servers were preserved.
- Schema is verified read-only during setup. **Do not run the fixture MySQL integration suite against this now-persistent development database.** Its local bootstrap rejects non-example.invalid identities, which now includes these real local accounts, before fixtures/migrations. Do not remove accounts or relax that guard to force a test pass. Previous Phase 2/3 integration evidence remains historical. No fixture/cleanup suite ran after account creation.
- No profile/password was overwritten by negative CSRF tests. Server/API logs and browser result JSON are private. Passwords/session tokens/hashes were excluded from reports.

## Troubleshooting and remaining state

If login appears unavailable, check private PHP/Vite logs and /api/v1/auth/session. Verify the two processes exist and the frontend proxy backend port matches servers.json. An origin mismatch means use the recorded localhost URL and restart with matching config, not disable CSRF. Port conflicts cause startup to select a new port; inspect servers.json. Repeated failed login is limited to ten attempts per IP/15 minutes; wait for the window, do not delete rate-limit data. Credential-file/account mismatches fail setup without resetting an existing password or promoting an account.

No remaining local-login blocker. Keep the two servers running for manual login. Owner should open the private credential JSON and confirm customer/admin access. The roadmap remains paused pending that confirmation; do not begin Phase 4.

Changed tracked/new files for this checkpoint: Config.php, Database.php, vite.config.ts; new backend/bin/local-setup.php; new scripts/start-local.ps1, stop-local.ps1, verify-local-login.mjs; backend/tests/run.php; backend/config/config.example.php; root/backend .env.example comments; this document and roadmap pause note in document 12. Earlier uncommitted Phase 3 work was preserved. No public design, routes, migration bytes, feature definitions, plan snapshots, payment logic or unrelated file was intentionally changed.
