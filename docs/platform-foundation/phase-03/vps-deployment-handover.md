# Phase 3.1 VPS deployment review — no production operations authorized

This is a review and future approval runbook, not an instruction to deploy now.
The current production architecture is the owner's confirmed Hostinger Ubuntu
22.04 VPS, private Node 22.24.0, Nitro, Nginx, Cloudflare Full (strict), systemd,
and a dedicated MariaDB container. The earlier shared-hosting/hPanel deployment
instructions are historical. No VPS, Cloudflare, DNS, firewall, Nginx, systemd,
credential or database configuration was accessed or changed for this review.

## Compatibility and release decision

The native build remains `npm run build`, with `.output/server/index.mjs` as the
application entry. Keep the existing loopback-only listener, reverse-proxy peer
validation, ingress restrictions and private runtime environment. The portable
password implementation remains unchanged and no native password addon is added.
Business logos remain validated private database blobs; no public upload directory
or separate backend is introduced.

**Do not enable commercial onboarding on public production with this adapter.**
Non-charging checkout is intentionally restricted to the explicitly authorized
local isolated Phase 3 environment. Production rejects that flag, irrespective of
request headers, tokens or query parameters. Simulated reconciliation is labelled
internally and cannot constitute real financial settlement. Existing closed
product execution boundaries remain closed.

A future public commercial rollout requires a separately reviewed, authoritative
payment/fulfillment path and production onboarding/delivery integration. This
phase does not implement real payment providers or authorize that rollout. Merely
applying 015/016 does not make public checkout available. Do not turn APP_ENV into
test or copy a development authorization flag to the production service.

For production-like acceptance now, use the built Node 22 artifact against the
guarded local database and the existing certificate-verified local TLS proxy test.
It exercises real transport metadata, trusted peer/origin enforcement and native
authentication without touching the VPS. A future Ubuntu preview must be a
separately approved deployment with a separate database, credentials, encryption
keys, hostname/cookie boundary, restricted ingress, approved-recipient mail and
explicit non-commercial records. It must not share production identities,
subscriptions, revenue or session authority. The current Windows/XAMPP exception
cannot be copied to Linux; no unverified Linux preview bypass was implemented.

## Migration review

Based on the owner's reported production ledger, 001–014 are applied. This work
did not query that ledger. All original migration files remain immutable.

| Pending migration                | Additive effects                                                                                                                                          |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 015_mock_purchase_onboarding.sql | Six tables: explicit development selection policy, browser-bound checkouts, payment attempts, private logos, purchase-bound onboarding, business profiles |
| 016_onboarding_delivery.sql      | Two tables: credential replacement cooldowns and mail transport acceptance receipts                                                                       |

Neither migration seeds administrators, changes existing hashes/MFA, or alters
existing business/subscriber records. Development fixture plans are created only
by the guarded local `phase3 init` command; **never execute it against production**.
There is no migration 017. Existing administrator roles, passwords, MFA ciphertext,
recovery codes, trusted devices, permissions and outbox payloads must be preserved.

Before any separately approved migration:

1. Review a read-only exact database identity and 001–014 checksums using the
   production private operator environment. Stop if the ledger differs, has partial
   steps, or pending versions are not exactly the reviewed 015 and 016.
2. Take an encrypted private, complete database backup including triggers, events
   and routines. Verify a restoration into a separate isolated database and compare
   ledger, schema, relationships and critical account counts without printing
   authentication material. Never restore over the owner or production database.
3. Check MariaDB 12.3.4 charset/collation compatibility for the new foreign keys,
   privileges and available storage. Local integration used MariaDB 10.4.32; an
   exact MariaDB 12.3.4/Linux reproduction has not been executed here.
4. Obtain deployment and production-write approval. Use the packaged native runner
   with explicit database and backup approval. Do not edit SQL/checksums or repair
   ledger entries to bypass a failure. Stop on failure; no destructive recovery.

The following are templates for a future authorized operator. Replace each
uppercase path/target from existing private configuration; no account-specific
path or service name is guessed:

```sh
NODE22 --env-file=PRIVATE_RUNTIME_ENV RELEASE/.output/server/operators/backend.mjs config:check
NODE22 --env-file=PRIVATE_RUNTIME_ENV RELEASE/.output/server/operators/backend.mjs db:check
NODE22 --env-file=PRIVATE_RUNTIME_ENV RELEASE/.output/server/operators/backend.mjs migrations:plan
NODE22 --env-file=PRIVATE_RUNTIME_ENV RELEASE/.output/server/operators/backend.mjs migrations:status
# ONLY after verified backup/restore and explicit production-write approval:
NODE22 --env-file=PRIVATE_RUNTIME_ENV RELEASE/.output/server/operators/backend.mjs migrations:apply --allow-write --database=EXACT_EXISTING_DATABASE --backup-confirmed --production-approved
```

The existing two administrators already exist. Do not provision, invite, reseed,
reset passwords, replace keys or re-enroll their MFA as part of this deployment.
No migration runs during application startup or build.

## Runtime configuration

Keep the existing production values for APP_ENV, APP_URL, APP_PUBLIC_URL,
APP_TIMEZONE, database identity/credentials, session policies, MFA_ENCRYPTION_KEY,
trusted-proxy configuration and sender credentials. The database listener stays
private on the owner's configured port 3307; application ingress remains the
existing private listener on 3100. These are infrastructure facts supplied by the
owner, not independently inspected values.

No new public/VITE-prefixed secret or normal production bypass is needed.
Development-only fields must remain absent or disabled in production:

```text
BLITZ_PHASE3_TEST_AUTHORIZED=0
BLITZ_PHASE3_MOCK_ENABLED=0
BLITZ_PHASE31_LIVE_SMTP_AUTHORIZED=0
# No BLITZ_TEST_CONFIG_FILE or development SMTP recipient allowlist.
```

The local authorized SMTP profile is separate from default capture. Its mailbox
password, approved recipient, encryption key, acceptance controls and all private
test files must never be packaged as production files or committed.

Nginx remains the immediate trusted backend peer. Preserve its existing header
sanitization and validated client-IP chain through Cloudflare; do not trust
arbitrary incoming forwarded/CF headers in Node, add wildcard proxies or collapse
visitors onto an unverified shared IP. Cloudflare Full (strict) is not a substitute
for backend transport verification. Confirm actual existing configuration only
under a later authorized operational review; none was changed here.

## Production mail scheduling proposal

Production uses the **packaged bounded operator**, not the local Windows test
worker and not a detached process started from the web server. It processes at
most 20 jobs per invocation and uses the existing database delivery lock.
Preserve pending encrypted payloads and the original MFA/outbox encryption key.

After separate scheduling approval, use the existing service identity and actual
private Node path in a systemd oneshot/timer. No unit was installed or enabled.
Example templates (replace paths/user privately):

```ini
# blitz-mail.service — proposed, not installed
[Unit]
Description=Blitz bounded encrypted mail outbox
After=network-online.target

[Service]
Type=oneshot
User=EXISTING_APPLICATION_USER
WorkingDirectory=/ACTUAL_RELEASE/.output
ExecStart=/ACTUAL_PRIVATE_NODE22 --env-file=/ACTUAL_PRIVATE/runtime.env --env-file=/ACTUAL_PRIVATE/mail-worker.env /ACTUAL_RELEASE/.output/server/operators/mail.mjs
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
TimeoutStartSec=600
KillMode=control-group
```

```ini
# blitz-mail.timer — proposed, not installed
[Unit]
Description=Run Blitz bounded mail processing

[Timer]
OnBootSec=60
OnUnitInactiveSec=60
AccuracySec=5
Unit=blitz-mail.service

[Install]
WantedBy=timers.target
```

The private worker-only environment adds `BLITZ_MAIL_WORKER_AUTHORIZED=1` to the
existing production SMTP/runtime configuration. No credentials belong in a unit
file or command argument. Node supports private env-file loading; subsequent env
files can override earlier file values. See [Node CLI documentation](https://nodejs.org/download/release/v22.23.0/docs/api/cli.html#--env-filefile).
An active systemd service is not started again by its timer. See the
[service](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)
and [timer](https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html)
documentation. Verify the installed Ubuntu systemd version before adopting units.

Review MAIL_TIMEOUT, max attempts, retry delay and backlog against this bounded
schedule. Current defaults are 15 seconds, five attempts and 300-second retries;
encrypted jobs expire after 30 minutes. SMTP acceptance is not inbox receipt.
Network interruption after relay acceptance can remain ambiguous; stable message
IDs, the connection lock and local acceptance receipts reduce duplicate risk but
cannot promise external exactly-once delivery. Production onboarding receipt
tracking must be verified before any future commercial enablement.

## Future rollout and rollback

After separate approval, retain the previous working Node artifact and private
environment, complete backup restoration checks, apply only reviewed additive
migrations, and deploy the reviewed artifact without changing accepted ingress.
Verify anonymous JSON bootstrap, existing administrator password/MFA, role and
tenant denials, secure cookies/CSRF, public/portfolio/PDF, account recovery and a
controlled mail recipient. Product execution and public non-charging settlement
must stay closed. Review sanitized outbox attempts and audit events.

Rollback restores the previous working **native Node artifact**, keeping the
same compatible private keys and database. Pause an approved mail schedule if
necessary to avoid concurrent old/new processing. Keep additive tables, ledger
records, purchases and pending jobs; no automatic down migration, truncation,
backup overwrite or password reset. If any data transition becomes incompatible,
stop and obtain a separately reviewed recovery plan. PHP remains source reference,
not a production runtime fallback on this VPS.
