> Configuration instructions below are historical. Use [the current portable development guide](../local-development.md). Root `.env` and `MAIL_TRANSPORT` supersede private owner profiles and recipient allowlists.

# Backend environment configuration

Phase 2.2 adds maintained `vlucas/phpdotenv` 5.8.1 parsing to the existing PHP loader. No authentication framework, database model, keys or private credentials were replaced. No schema migration is required.

## Actual owner files and precedence

Canonical frontend: http://localhost:3001. PHP: http://127.0.0.1:8083. Persistent schema: `blitz-new-dev-testing`.

Private files live outside Git and web/deployment roots:

- `C:\Users\Aashish Risal\AppData\Local\BlitzElements\foundation\owner.php`: existing database, storage and encryption configuration. Retained unchanged.
- `C:\Users\Aashish Risal\AppData\Local\BlitzElements\foundation\owner-mail.php`: retained mail configuration. Its credentials are not copied or overwritten.
- `C:\Users\Aashish Risal\AppData\Local\BlitzElements\foundation\backend.env`: new optional backend-only dotenv overlay. Created with comments, no credentials; ACL restricted to current owner and SYSTEM.

Lowest to highest precedence:

1. Existing documented service defaults.
2. Private PHP array selected explicitly by `BLITZ_CONFIG_FILE` (or the existing private backend config path fallback).
3. Allowlisted mail-only overlay selected by `BLITZ_MAIL_CONFIG_FILE`.
4. Allowlisted **non-empty** dotenv entries from the explicitly selected `BLITZ_ENV_FILE`.
5. Explicit process environment variables, including deliberate empty values.

Blank dotenv placeholders preserve working lower-precedence values. They do not erase passwords/keys. Remove a variable or use a deliberate process override to change that behavior; an empty required production secret fails validation. Unknown dotenv keys or malformed content fail closed with sanitized errors. Parser text and secret values are never returned to a browser. No repository dotenv file is automatically loaded by PHP. The repository `.env` remains untouched; Vite may read it for its own development lifecycle. Never place backend secrets in `VITE_` values.

Owner startup selects all three private files and fixes owner origin/schema/environment. An override that changes owner schema, environment or origin is rejected. An isolated PHP fixture configuration cannot be redirected into the owner database through dotenv/process overrides. Tests explicitly unset `BLITZ_ENV_FILE` and `BLITZ_MAIL_CONFIG_FILE`, use capture, and validate their exact test schema and write authorization.

## Local startup and diagnostics

```powershell
powershell -NoProfile -File scripts/start-foundation.ps1
```

This validates database identity, migration checksums and the existing encryption key; then starts hidden loopback frontend, PHP and owner mail worker. It waits for session/CSRF readiness. It never seeds, resets or migrates on startup. Stop only the recorded verified processes with `scripts/stop-foundation.ps1`. A restart preserves stored accounts, device trust and session files.

Standalone backend/worker commands must use identical selectors:

```powershell
$privateRoot = Join-Path $env:LOCALAPPDATA 'BlitzElements/foundation'
$env:BLITZ_FOUNDATION_LOCAL = '1'
$env:BLITZ_CONFIG_FILE = Join-Path $privateRoot 'owner.php'
$env:BLITZ_MAIL_CONFIG_FILE = Join-Path $privateRoot 'owner-mail.php'
$env:BLITZ_ENV_FILE = Join-Path $privateRoot 'backend.env'
php backend/bin/config-check.php --check-private-config
php backend/bin/recovery-worker.php
```

The diagnostic prints validation booleans, environment and whether secrets are configured; it never prints their values. The one-shot worker drains up to ten eligible jobs. `start-foundation.ps1` runs the existing continuously supervised owner loop for local use. Production needs its own least-privileged supervisor/scheduler. A private-file edit takes effect on the next PHP request; the long-running worker must be restarted to pick it up. Restart the whole owner stack to ensure consistent settings.

## Supported dotenv and process fields

All service configuration keys accepted by `Config::environmentKeys()` are listed below. Only listed fields may appear in backend dotenv. Do not add invented `APP_NAME`, `APP_DEBUG`, `DB_CHARSET`, `SESSION_SECURE`, `TWO_FACTOR_REQUIRED`, `MAIL_VERIFY_TLS`, `MAIL_DEBUG` or `MAIL_SMTP_AUTH` switches: application branding, UTF-8 storage, mandatory two-factor authentication, production Secure cookies, TLS peer/name validation, SMTP authentication and disabled debug output are enforced behavior, not optional controls. There is no UI switch to weaken them. Set PHP `display_errors=Off` operationally in production as well.

| Field                             | Purpose/category | Format                               | Required                                              | Default                    | Development/production behavior                                                                                  |
| --------------------------------- | ---------------- | ------------------------------------ | ----------------------------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `MAIL_TIMEOUT`                    | Mail             | Integer 5-120 seconds                | No                                                    | 15                         | SMTP timeout; examples use 30.                                                                                   |
| `MAIL_REPLY_TO_NAME`              | Mail             | Display name                         | No                                                    | empty                      | Supported by PHPMailer addReplyTo, independent from From name.                                                   |
| `MAIL_MAX_ATTEMPTS`               | Mail             | Integer 1-20                         | No                                                    | 5                          | After final failed attempt the payload is expired and cleared; delivery history remains.                         |
| `MAIL_RETRY_DELAY_SECONDS`        | Mail             | Integer 30-3600 seconds              | No                                                    | 300                        | Retry delay. Processing claim lease remains 300 seconds.                                                         |
| `TRUST_ADMIN_ENABLED`             | Security         | 1/0 or true/false                    | No                                                    | 0 production; 1 local      | Explicit policy for privileged trusted-browser exemptions. Does not bypass fresh two-factor checks.              |
| `TRUST_ADMIN_DAYS`                | Security         | Integer 0-365 days                   | No                                                    | 7                          | Fixed administrator trust expiry; no sliding password-only renewal.                                              |
| `TRUST_SUBSCRIBER_DAYS`           | Security         | Integer 0-365 days                   | No                                                    | 30                         | Fixed subscriber trust expiry.                                                                                   |
| `REMEMBER_IDLE_SECONDS`           | Security         | Seconds                              | No                                                    | 604800                     | Subscriber remembered-session inactivity.                                                                        |
| `REMEMBER_ABSOLUTE_SECONDS`       | Security         | Seconds                              | No                                                    | 2592000                    | Subscriber remembered-session absolute expiry.                                                                   |
| `ADMIN_REMEMBER_IDLE_SECONDS`     | Security         | Seconds                              | No                                                    | 43200                      | Privileged remembered-session inactivity.                                                                        |
| `ADMIN_REMEMBER_ABSOLUTE_SECONDS` | Security         | Seconds                              | No                                                    | 604800                     | Privileged remembered-session absolute expiry.                                                                   |
| `MAIL_QUEUE_ENABLED`              | Mail             | 1/0 or true/false                    | No                                                    | 0                          | Queues general security delivery; SMTP public recovery always queues regardless of this flag.                    |
| `MAIL_FROM_NAME`                  | Mail             | Display name; quote spaces in dotenv | No                                                    | Blitz Elements             | Owner template uses Blitz Elements Registration.                                                                 |
| `MAIL_REPLY_TO`                   | Mail             | Actual reply email                   | No                                                    | none                       | products@blitzelement.com for owner transactional mail.                                                          |
| `APP_PUBLIC_URL`                  | Application      | Public origin URL                    | No                                                    | https://blitzelement.com   | Brand asset origin in transactional email.                                                                       |
| `APP_DEVELOPMENT_URL`             | Compatibility    | URL                                  | No                                                    | none                       | Legacy accepted metadata; does not control action links. APP_URL is authoritative.                               |
| `MAIL_SENDER_CONFIRMED`           | Mail             | 1/0 or true/false                    | 1 for SMTP sending/production                         | not confirmed              | Operator authorization assertion; not proof of alias acceptance or actual receipt.                               |
| `MFA_ENCRYPTION_KEY`              | Security         | Private base64 encoding of 32 bytes  | Yes for security operations and production validation | none                       | Reuse the existing key. It decrypts enrolled authenticators and encrypted outbox; never regenerate during setup. |
| `APP_ENV`                         | Application      | production; development; test        | Explicit for deployment                               | production                 | Owner is development; packaged runtime rejects other values.                                                     |
| `APP_URL`                         | Application      | Origin URL, no path/query/fragment   | Yes                                                   | none                       | Owner must be http://localhost:3001; production requires HTTPS.                                                  |
| `APP_TIMEZONE`                    | Application      | IANA timezone                        | No                                                    | UTC                        | Validated application timezone; stored security timestamps remain UTC.                                           |
| `DB_HOST`                         | Database         | Hostname or IP                       | Yes                                                   | none                       | Owner and isolated fixtures require 127.0.0.1.                                                                   |
| `DB_PORT`                         | Database         | Integer 1-65535                      | Yes                                                   | none                       | 3306 locally.                                                                                                    |
| `DB_NAME`                         | Database         | Schema name                          | Yes in production; set explicitly locally             | Legacy fallback blitz-auth | Owner is blitz-new-dev-testing. Do not copy test database names into owner settings.                             |
| `DB_USERNAME`                     | Database         | Database account                     | Yes                                                   | none                       | Production rejects root; use least privilege.                                                                    |
| `DB_PASSWORD`                     | Database         | Private secret                       | Yes except exact guarded local XAMPP boundary         | none                       | Never place in VITE_ variables or reports.                                                                       |
| `DB_TLS_CA`                       | Database         | Private CA file path                 | When DB TLS is required                               | none                       | PDO validates the server certificate when configured; require this for remote production DB traffic.             |
| `SESSION_PATH`                    | Storage          | Existing private writable directory  | Yes                                                   | none                       | PHP server-side session files; outside document root.                                                            |
| `SESSION_IDLE_SECONDS`            | Security         | Seconds                              | No                                                    | 1800                       | Normal inactivity limit; observational session polling does not renew activity.                                  |
| `SESSION_ABSOLUTE_SECONDS`        | Security         | Seconds                              | No                                                    | 43200                      | Normal absolute expiry; cookie is not persistent.                                                                |
| `MAIL_TRANSPORT`                  | Mail             | spool or smtp                        | Yes for mail; smtp in production                      | none                       | spool is private nonproduction capture only.                                                                     |
| `MAIL_FROM`                       | Mail             | Authorized sender email              | SMTP                                                  | none                       | registration@blitzelement.com; never silently substituted.                                                       |
| `MAIL_HOST`                       | Mail             | SMTP hostname                        | SMTP                                                  | none                       | smtp.hostinger.com for the approved owner mailbox.                                                               |
| `MAIL_PORT`                       | Mail             | TCP port                             | SMTP                                                  | none                       | 465 implicit TLS, or 587 with STARTTLS.                                                                          |
| `MAIL_USERNAME`                   | Mail             | SMTP authentication identity         | SMTP                                                  | none                       | Owner Products mailbox, not the Registration alias.                                                              |
| `MAIL_PASSWORD`                   | Mail             | Private actual mailbox secret        | SMTP                                                  | none                       | Not the Blitz application password. Enter only in private configuration.                                         |
| `MAIL_ENCRYPTION`                 | Mail             | ssl or tls                           | SMTP                                                  | none                       | 465 requires ssl; 587 requires tls. Certificate checking cannot be disabled.                                     |
| `MAIL_SPOOL_PATH`                 | Mail             | Existing private writable directory  | Capture mode                                          | none                       | Sensitive test links must remain private. Never use capture as mailbox-ownership proof.                          |
| `PAYMENT_PROVIDER`                | Compatibility    | Provider-specific string/secret      | No for this foundation                                | none                       | Legacy service configuration only. Public payment/product/webhook operations remain blocked; leave unset.        |
| `KHALTI_SECRET_KEY`               | Compatibility    | Provider-specific string/secret      | No for this foundation                                | none                       | Legacy service configuration only. Public payment/product/webhook operations remain blocked; leave unset.        |
| `KHALTI_MODE`                     | Compatibility    | Provider-specific string/secret      | No for this foundation                                | none                       | Legacy service configuration only. Public payment/product/webhook operations remain blocked; leave unset.        |
| `WHATSAPP_VERIFY_TOKEN`           | Compatibility    | Provider-specific string/secret      | No for this foundation                                | none                       | Legacy service configuration only. Public payment/product/webhook operations remain blocked; leave unset.        |
| `WHATSAPP_APP_SECRET`             | Compatibility    | Provider-specific string/secret      | No for this foundation                                | none                       | Legacy service configuration only. Public payment/product/webhook operations remain blocked; leave unset.        |
| `WHATSAPP_ACCESS_TOKEN`           | Compatibility    | Provider-specific string/secret      | No for this foundation                                | none                       | Legacy service configuration only. Public payment/product/webhook operations remain blocked; leave unset.        |
| `WHATSAPP_PHONE_ID`               | Compatibility    | Provider-specific string/secret      | No for this foundation                                | none                       | Legacy service configuration only. Public payment/product/webhook operations remain blocked; leave unset.        |
| `UPLOAD_PATH`                     | Storage          | Existing private writable directory  | For supported private storage operations              | none                       | Never a public upload path; future file features stay unavailable.                                               |
| `LOG_PATH`                        | Storage          | Existing private writable directory  | For operational logging                               | none                       | Restricted logs; no credentials or reusable tokens.                                                              |

Selector variables are process configuration, not dotenv fields: `BLITZ_CONFIG_FILE`, `BLITZ_MAIL_CONFIG_FILE`, `BLITZ_ENV_FILE`. `BLITZ_LOCAL_PHP_PORT` is a non-secret Vite development proxy port; canonical owner startup selects 8083. `BLITZ_FOUNDATION_LOCAL` is a restricted local launch assertion and cannot independently enable a database exception. The required private PHP flag plus exact Windows/XAMPP identity, loopback, schema allowlist and environment checks still apply. `BLITZ_PHASE2_REGRESSION` is an explicit test-runner selector, never an application setting. Do not use isolated fixture/provisioning commands on the owner database.

## Templates and production

The single current `.env.example` contains public defaults and empty secret entries only. The following legacy PHP overlay procedure is historical. Copy a template to a private location **outside the repository/document root**, supply actual production database/storage/email values and the existing appropriate key, then explicitly set `BLITZ_ENV_FILE`. Do not reuse the owner development PHP base in production. Back up encrypted records and their key with separate access controls before any approved migration/release; never generate a replacement key just to satisfy startup.

Production requires `APP_ENV=production`, HTTPS canonical origin, explicit schema, a non-root least-privileged database account/password, valid 32-byte private encryption key, private storage and approved SMTP configuration. Port 465 pairs with `ssl`; port 587 pairs with `tls`. Deployment packages hard-disable local database exceptions and define a production-only bootstrap marker; a development/test configuration is rejected even if accidentally supplied. No seed, owner mail loop/probe, dotenv file, owner configuration or test fixture is packaged. Production setup/deployment itself remains unauthorized.

`.gitignore` excludes `.env`, private `.env.*` and `*.env` overlays while retaining the safe examples. Packaging rejects private environment filenames, private PHP configuration and secret markers in client HTML/JS/CSS. There were no tracked actual `.env`, backend `.env`, `.dev.vars` or private PHP configuration files found in the checked Git paths/history. This path/history check is not a forensic guarantee that no arbitrary historical source file ever contained a secret. Any discovered historical credential must be rotated and reviewed; do not rewrite published history automatically.

See [email setup](email-configuration-guide.md) for exact Hostinger identities, private password setup, owner-only probe and recipient/header verification. SMTP remains unverified because the private password is absent. Do not substitute the Products From identity or disable TLS to make an alias test pass.

Quote dotenv values containing spaces or comment characters using phpdotenv syntax, and enter secrets in the private editor rather than shell arguments. Do not copy examples into Vite configuration. Validation never logs parser payloads or actual secret values. Environment and queue behavior were verified by 22 configuration checks plus five real isolated MariaDB mail-policy checks. The final owner diagnostic confirmed this exact file-selection path is active; owner database/key/credential records matched the pre-change snapshot.
