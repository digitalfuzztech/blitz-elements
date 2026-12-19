# Local development after approved native cutover

Start MariaDB manually in XAMPP, open the project in PhpStorm, then run:

    npm run dev

Open http://localhost:3001. The terminal stays occupied. Ctrl+C or closing that terminal stops the application. XAMPP/MariaDB remain manually controlled. Port 3001 is strict: conflicts fail with the owning PID and never select another port or kill an unrelated process.

## Foreground ownership

On Windows, the Node launcher runs a foreground PowerShell supervisor in the same console. It reuses scripts/windows-dev-session.cs: children start suspended, enter a KILL_ON_JOB_CLOSE Windows Job Object, then resume. The supervisor watches the Node/npm/console owner identities. Closing the console, killing the supervisor, or losing an ancestor stops the contained application tree. This Windows helper preserves the existing lifecycle protection; it is not a detached PowerShell server.

Vite and the API use one Node runtime and HTTP listener. There is no PHP HTTP port, PHP mail loop, separate backend server or permanent redirect listener. On other platforms the same launcher runs the Vite API directly.

Verified with the actual npm run dev command using Windows ConPTY: three startup/Ctrl+C cycles, terminal closure, forced supervisor death and forced npm-console owner death all released 3001 and stopped the contained processes. A separate owner-database anonymous smoke test also passed. No actual owner password/MFA login was attempted.

## Private configuration

Windows development and the operator CLI default to:

    %LOCALAPPDATA%\BlitzElements\native\owner.json

That file is outside Git with restricted NTFS access. It retains the original database settings and encryption key. Alternatively select an absolute external JSON/dotenv file with BLITZ_NATIVE_ENV_FILE. Explicit process variables take precedence. Production never auto-loads the Windows owner fallback; isolated tests skip it entirely.

Repository .env is retained unchanged for legacy reference. Native startup/build disables Vite dotenv loading and the installed TanStack hook that independently reads root/.env despite envDir=false. All other standard framework plugins remain. Conflicting database aliases still fail closed. This prevents a stale legacy DB_DATABASE from entering the native runtime.

.env.example is a sanitized supported-field reference. A minimal private local definition, with placeholders to replace privately:

    {
      "APP_ENV": "development",
      "APP_URL": "http://localhost:3001",
      "APP_TIMEZONE": "Asia/Kathmandu",
      "DB_HOST": "127.0.0.1",
      "DB_PORT": "3306",
      "DB_NAME": "blitz-new-dev-testing",
      "DB_USERNAME": "root",
      "DB_PASSWORD": "",
      "BLITZ_FOUNDATION_LOCAL": "1",
      "FOUNDATION_LOCAL_XAMPP": "1",
      "MFA_ENCRYPTION_KEY": "KEEP_THE_EXISTING_PRIVATE_KEY",
      "SESSION_IDLE_SECONDS": "1800",
      "SESSION_ABSOLUTE_SECONDS": "43200",
      "MAIL_TRANSPORT": "spool",
      "MAIL_SPOOL_PATH": "ABSOLUTE_PRIVATE_CAPTURE_DIRECTORY"
    }

The root/blank password and local_operator contact assurance apply only to the exact existing local-development/XAMPP boundary. Never copy them to production. Existing administrators were not reseeded or reset.

SMTP fields remain MAIL_HOST=smtp.hostinger.com, MAIL_PORT=465, MAIL_ENCRYPTION=ssl, MAIL_USERNAME=products@blitzelement.com, private MAIL_PASSWORD, MAIL_FROM=registration@blitzelement.com and MAIL_REPLY_TO=products@blitzelement.com. Existing values are preserved privately. MAIL_SENDER_CONFIRMED records operator sender authorization; do not set it merely to bypass validation. Real authentication/alias acceptance/delivery/receipt remain unverified.

The current local transport stays spool and no automatic mail worker starts with dev. Queue settings include MAIL_QUEUE_ENABLED, MAIL_MAX_ATTEMPTS, MAIL_RETRY_DELAY_SECONDS and MAIL_TIMEOUT. A bounded, foreground invocation processes at most 20 persisted jobs and exits:

    npm run backend -- mail:process --allow-write --database=blitz-new-dev-testing

Run it deliberately after reviewing the intended queue/transport. Switching to SMTP can send real queued mail. No detached daemon or scheduler is installed locally.

## Diagnostics and tests

    npm run backend -- config:check
    npm run backend -- db:check
    npm run backend -- migrations:status
    npm run backend -- admin:inspect

These are read-only. All 14 owner migrations now exist. No migration executes on ordinary startup/build.

For mutation/security regression tests, use the private isolated test configuration:

    $env:BLITZ_TEST_CONFIG_FILE = Join-Path $env:LOCALAPPDATA 'BlitzElements/typescript-migration/test.json'
    $env:BLITZ_MIGRATION_TEST_AUTHORIZED = '1'
    npm run test:native:database
    npm run test:native:services
    npm run test:native:platform
    python scripts/test-native-windows-lifecycle.py

Clear test variables before manual owner use:

    Remove-Item Env:BLITZ_TEST_CONFIG_FILE,Env:BLITZ_MIGRATION_TEST_AUTHORIZED -ErrorAction SilentlyContinue

## Reference and rollback

    npm run dev:legacy:php

This opt-in command retains the prior foreground Job Object PHP/Vite/mail workflow and explicitly enables the legacy proxy. Stop the native terminal first. It uses the original private PHP configuration, accounts and encryption key. Do not run both against the owner database simultaneously. Additive 013/014 may remain unused by PHP; do not delete tables or ledger entries.

The production build remains npm run build and .output/server/index.mjs. Production uses its own server process environment and Hostinger-assigned host/port. No production cutover is authorized by this local transition.

