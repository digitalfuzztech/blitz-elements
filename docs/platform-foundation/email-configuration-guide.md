> Configuration instructions below are historical. Use [the current portable development guide](../local-development.md). Root `.env` and `MAIL_TRANSPORT` supersede private owner profiles and recipient allowlists.

# Private transactional email configuration

Phase 2.1 status: the owner confirms `registration@blitzelement.com` exists as an alias of the Products mailbox. SMTP host connection, port 465 TLS certificate validation and the SMTP greeting were verified. **SMTP authentication, alias acceptance, actual delivery and received headers are not verified.** The private password is absent. No real mail was sent; the owner worker remains on private capture.

The private template is already created at:

`C:\Users\Aashish Risal\AppData\Local\BlitzElements\foundation\owner-mail.php`

It is outside Git, frontend assets and deployment artifacts. Its ACL is limited to the current developer and SYSTEM. Enter the actual Products **mailbox** password directly in `MAIL_PASSWORD`. Do not paste it in conversation or use the Blitz application password. Leave `MAIL_TRANSPORT` as `spool` until deliberate verification. Required template fields:

```php
<?php
return [
    'MAIL_TRANSPORT' => 'spool', // Switch deliberately after SMTP acceptance/receipt review.
    'MAIL_HOST' => 'smtp.hostinger.com',
    'MAIL_PORT' => '465',
    'MAIL_ENCRYPTION' => 'ssl',
    'MAIL_USERNAME' => 'products@blitzelement.com',
    'MAIL_PASSWORD' => '', // Enter privately; never commit.
    'MAIL_FROM' => 'registration@blitzelement.com',
    'MAIL_FROM_NAME' => 'Blitz Elements Registration',
    'MAIL_REPLY_TO' => 'products@blitzelement.com',
    'MAIL_SENDER_CONFIRMED' => '1', // Operator authorization, not delivery proof.
    'APP_PUBLIC_URL' => 'https://blitzelement.com',
    'APP_DEVELOPMENT_URL' => 'http://localhost:3001',
];
```

The SMTP login identity and From identity are independent. PHPMailer verifies TLS peer certificates and names and rejects self-signed certificates. Debug logging is disabled. The loader accepts only allowlisted mail fields through `BLITZ_MAIL_CONFIG_FILE`; the private mail overlay cannot change account roles or database selection. Root `.env` is not automatically loaded by PHP.

After saving the password, deliberately invoke:

```powershell
php backend/bin/owner-smtp-probe.php --send-owner-alias-probe
```

This guarded local-only command validates the owner database/origin and exact approved SMTP identities, then sends only to `admin@blitzelement.com` and `products@blitzelement.com`. It does not enable the worker's SMTP transport or modify passwords. The script is excluded from production packaging. An empty password produces a precise blocker and sends nothing. Success records SMTP acceptance only, with a private reference in `smtp-alias-probe-result.json`; it explicitly leaves receipt unverified. Errors are sanitized and no credentials, bodies or tokens are printed.

The owner must inspect both actual inboxes, including spam, and confirm:

- Visible From is `Blitz Elements Registration <registration@blitzelement.com>`.
- Reply-To is `products@blitzelement.com`.
- Both HTML and plain-text versions render appropriately.
- The received Authentication-Results reports available SPF, DKIM and DMARC results.

Do not equate PHPMailer success with receipt. Hostinger currently documents alias sending as supported in its Mail Web App rather than external clients: [official alias limitations](https://www.hostinger.com/support/4469114-differences-and-applications-of-catch-all-forwarder-and-email-alias-at-hostinger/). This is a provider warning, not evidence that this particular account's SMTP attempt has failed. The owner specifically authorizes testing its existing configuration first. If rejected or rewritten, keep the desired sender unchanged, record a sanitized provider result, and ask Hostinger whether this alias/account supports authenticated external sending or an approved sender route. A separately authorized sender/mailbox is an option only after the owner chooses it. Do not silently substitute From, disable TLS, forge headers, change DNS or purchase a mailbox.

After successful acceptance and recipient/header review, explicitly set `MAIL_TRANSPORT` to `smtp` and restart the owner services:

```powershell
powershell -NoProfile -File scripts/stop-foundation.ps1
powershell -NoProfile -File scripts/start-foundation.ps1
```

Startup detects this private template and starts the hidden loopback frontend/PHP and `owner-mail-loop.php`. The loop is owner-development-only and keeps database mail processing available. Its process identity is recorded and checked before stopping. It never seeds or migrates on startup. The readiness check waits for a valid anonymous session/CSRF response before presenting the URL.

For a supervised non-development worker, provide private `BLITZ_CONFIG_FILE` and `BLITZ_MAIL_CONFIG_FILE`, then schedule `php backend/bin/recovery-worker.php` at least once per minute. The owner loop and probe are not production worker commands.

Existing encrypted outbox behavior is preserved: no synchronous SMTP inside public password recovery requests, generic public responses, claim windows, five-minute retries, 30-minute queue expiry, delivery attempt history and cleared delivered/expired ciphertext. Stable job Message-ID assists duplicate handling; delivery is at-least-once across crashes. Local capture is marked as capture, never real delivery. Private capture files contain sensitive links and must remain restricted. Automated tests always use the isolated capture configuration and reserved example recipients.

Finally, request recovery separately for each administrator via `http://localhost:3001/forgot-password`, let the worker deliver it, inspect the actual sender and canonical localhost reset link, and open the reset page. Do not complete an owner password change unless the owner elects to do so. Isolated tests verify single-use/expiry/account binding, session/trust invalidation and retained MFA. Real owner recovery delivery remains incomplete until these SMTP and recipient checks pass.

Registration-related sender configuration is reusable for existing activation, invitation and security mail. Purchase registration/bootstrap credentials and full onboarding remain Phase 3 work and are not implemented here. Local reset/activation links are usable only on the canonical local machine; APP_URL stays `http://localhost:3001` for CSRF, not the public website origin.

## Phase 2.2 environment integration

The owner mail PHP file remains unchanged and compatible. The actual backend and owner mail worker now also load the private dotenv overlay at `C:\Users\Aashish Risal\AppData\Local\BlitzElements\foundation\backend.env`, selected by `BLITZ_ENV_FILE`. Read [the complete environment guide](environment-configuration-guide.md) for the supported fields, validation and precedence. PHP does not automatically load the repository `.env`.

Existing PHP configuration loads first, mail-only PHP settings next, non-empty backend dotenv entries next, and explicit process environment overrides last. Blank dotenv placeholders preserve existing passwords and encryption keys. Keep each override in one intentional place; do not copy credentials into several competing files. The owner startup command passes identical selectors to HTTP PHP and the mail worker. The SMTP alias probe uses this same loader, including dotenv; it no longer bypasses the documented overlay.

For new SMTP setup, place these non-secret fields in the private backend.env and enter the password directly there (or retain it in owner-mail.php). Leave capture enabled until the deliberate test and receipt/header review pass:

```dotenv
MAIL_TRANSPORT=spool
MAIL_HOST=smtp.hostinger.com
MAIL_PORT=465
MAIL_ENCRYPTION=ssl
MAIL_USERNAME=products@blitzelement.com
MAIL_PASSWORD=
MAIL_FROM=registration@blitzelement.com
MAIL_FROM_NAME="Blitz Elements Registration"
MAIL_REPLY_TO=products@blitzelement.com
MAIL_REPLY_TO_NAME="Blitz Elements"
MAIL_TIMEOUT=30
MAIL_QUEUE_ENABLED=true
MAIL_MAX_ATTEMPTS=5
MAIL_RETRY_DELAY_SECONDS=300
MAIL_SENDER_CONFIRMED=1
```

Actual supported names are `MAIL_FROM` and `MAIL_REPLY_TO`, not ignored `*_ADDRESS` aliases. SMTP authentication is always on, TLS peer/name verification cannot be disabled, and SMTP debug is always off; no optional weakening fields exist. Set `ssl` for port 465, `tls` for 587. The queue uses configured retry delay and maximum attempts; exhausted jobs expire and clear encrypted payloads while preserving attempt history. Five actual MariaDB checks verified the configurable queue policy without connecting to SMTP.

Run `php backend/bin/owner-smtp-probe.php --send-owner-alias-probe` only after entering the real Products mailbox password privately. It sends only to the two approved owner mailboxes and still requires recipient confirmation of actual From/Reply-To, rendering and authentication headers. It never silently substitutes a sender. The password remains absent at this checkpoint; no real delivery or new alias acceptance is claimed. No actual mailbox, DNS or provider setting was changed.

The existing `start-foundation.ps1` starts the owner worker automatically. For standalone draining, set the three private selectors exactly as shown in the environment guide and run `php backend/bin/recovery-worker.php`. Restart the owner stack after editing private configuration so the long-running worker and HTTP process agree. Automated tests continue to use a separate capture configuration and reserved fixture addresses.
