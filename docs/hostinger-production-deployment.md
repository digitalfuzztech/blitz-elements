# Hostinger production deployment

Current production is the owner's Ubuntu VPS with Nginx, Cloudflare Full (strict), private Node/MariaDB and systemd. Use the [current Phase 3.1 VPS handover](platform-foundation/phase-03/vps-deployment-handover.md). The shared-hosting/hPanel sections below are historical migration context, not a description of or authorization to change current production.

Deployment of this phase is not approved. The current review does not access production; no production database writes, infrastructure changes, deployment or push occurred.

Argon2/glibc update: native node-argon2 is replaced by portable hash-wasm in bounded Node workers. npm run build now also packages plain-JavaScript private operator tools under server/operators inside .output. See [compatibility results](hostinger-argon2-compatibility.md) and [empty-database initialization](hostinger-production-initialization.md). The following historical paths must be resolved against the actual deployed artifact, not a presumed source checkout.

## Configuration compatibility after portable cleanup

Production continues to consume securely injected process variables. Explicitly set
`APP_ENV=production`; repository `.env` is then ignored. Preserve the existing
production MFA key and database credentials. Do not copy the fresh local database
configuration to the VPS. Mock checkout is rejected in production. Migrations and
seed operations remain separate, backed-up, explicitly targeted operator actions;
no migration runs on startup. Packaged operators are under `server/operators`.
Ordinary production mail uses `MAIL_TRANSPORT` with authenticated TLS SMTP; it no
longer needs historical Phase 3 recipient authorization flags. Deployment is still
not authorized. See [the standard command/configuration guide](local-development.md).

## Settings

| Setting      | Value                          |
| ------------ | ------------------------------ |
| Website type | Existing Node.js Web App       |
| Framework    | Nitro                          |
| Node         | 22.x                           |
| Build        | npm run build                  |
| Output       | .output                        |
| Entry        | server/index.mjs               |
| Root         | ./                             |
| Domain       | blitzelement.com               |
| Repository   | digitalfuzztech/blitz-elements |

npm ci and npm run build succeed. The ordinary build emits the actual native API handlers. Local startup is node .output/server/index.mjs. Nitro consumes runtime PORT/NITRO_PORT and HOST/NITRO_HOST; preserve the host-provided values ([Nitro Node documentation](https://nitro.build/deploy/runtimes/node)).

## Runtime environment

Set these through hPanel runtime environment, not VITE variables or build-only substitution. Examples contain no real credentials. DB_NAME is canonical; DB_DATABASE is an alias and conflicting values fail. DATABASE_URL may replace the database tuple, with conflicts rejected.

    APP_ENV=production
    APP_URL=https://blitzelement.com
    APP_TIMEZONE=Asia/Kathmandu
    DB_HOST=ACTUAL_HOSTINGER_MYSQL_HOST
    DB_PORT=3306
    DB_NAME=ACTUAL_PREFIXED_DATABASE
    DB_USERNAME=ACTUAL_NON_ROOT_DATABASE_USER
    DB_PASSWORD=PRIVATE_NONEMPTY_PASSWORD
    MFA_ENCRYPTION_KEY=ORIGINAL_PRIVATE_BASE64_KEY
    TRUSTED_PROXY_IPS=VERIFIED_EXACT_PROXY_PEER_IPS
    SESSION_IDLE_SECONDS=1800
    SESSION_ABSOLUTE_SECONDS=43200
    REMEMBER_IDLE_SECONDS=604800
    REMEMBER_ABSOLUTE_SECONDS=2592000
    ADMIN_REMEMBER_IDLE_SECONDS=43200
    ADMIN_REMEMBER_ABSOLUTE_SECONDS=604800
    TRUST_ADMIN_ENABLED=0
    TRUST_ADMIN_DAYS=7
    TRUST_SUBSCRIBER_DAYS=30
    MAIL_TRANSPORT=smtp
    MAIL_HOST=smtp.hostinger.com
    MAIL_PORT=465
    MAIL_ENCRYPTION=ssl
    MAIL_USERNAME=products@blitzelement.com
    MAIL_PASSWORD=PRIVATE_SMTP_PASSWORD
    MAIL_FROM=registration@blitzelement.com
    MAIL_FROM_NAME="Blitz Elements Registration"
    MAIL_REPLY_TO=products@blitzelement.com
    MAIL_REPLY_TO_NAME="Blitz Elements"
    MAIL_SENDER_CONFIRMED=1
    MAIL_QUEUE_ENABLED=1
    MAIL_TIMEOUT=30
    MAIL_MAX_ATTEMPTS=5
    MAIL_RETRY_DELAY_SECONDS=300

MAIL_SENDER_CONFIRMED=1 is appropriate only after Hostinger authorizes registration@ as a sender for the authenticated account. Preserve the original MFA key because MFA and pending mail share encryption. DB_TLS_CA optionally selects a private MySQL CA file. UPLOAD_PATH must be a persistent private directory outside the deployed project for retained attachments. Legacy SESSION_PATH/MAIL_SPOOL_PATH/LOG_PATH are unnecessary for native production operation. Provider configuration remains dormant; no unfinished provider routes are enabled.

Forwarded headers require an exact TCP peer in TRUSTED_PROXY_IPS, or explicitly verified Linux Unix-socket transport. Do not guess addresses or enable Unix trust from an absent peer alone. Follow the [reverse-proxy diagnostic and verification runbook](hostinger-reverse-proxy-security.md) before configuring either mode. In particular, a socket listener banner does not establish proxy exclusivity or header sanitization.

## Bounded mail scheduling

[Hostinger's Node cron instructions](https://www.hostinger.com/support/how-to-run-cron-jobs-for-node-js-websites-at-hostinger/) document UTC scheduling, explicit environment loading, a 255-character command limit and a 30-minute cap. This plan uses short-lived CLI processing of at most 20 jobs per invocation. No persistent worker daemon or public setup/cron endpoint is required.

After account verification and scheduling approval, add BLITZ_MAIL_WORKER_AUTHORIZED=1 to the private scheduler environment. Replace ACCOUNT with the real account, and verify the deployed script path:

    ACTUAL_NODE22_EXECUTABLE --env-file=ACTUAL_PRIVATE_ENV ACTUAL_ARTIFACT_ROOT/server/operators/mail.mjs

Copy the actual Node executable and artifact/private-env paths from hPanel and ensure the final command is at most 255 characters. Choose a supported frequency for the actual backlog. Commands use UTC and do not inherit the web app environment automatically. The wrapper requires explicit authorization. No TypeScript strip flag is needed for the packaged .mjs tool. Confirm actual hPanel command/path and SSH availability before enabling it.

## Approved rollout procedure

1. Complete unresolved coverage in backend-migration-verification.md and verify actual proxy/SMTP/MySQL/account capabilities.
2. Review the diff, immutable migrations, private runtime configuration and tested full backup. Obtain explicit push/deploy/production-write approval.
3. Run configuration/connection/status commands privately. Apply migrations with exact target, --allow-write, --backup-confirmed and --production-approved as documented in database-migration-guide.md. Never put migration execution in npm build/startup.
4. Provision administrators only if absent using admin-provisioning-guide.md; do not reset existing accounts. Keep pending jobs and encryption keys.
5. Deploy the reviewed branch through the existing connected repository using unchanged settings. Verify anonymous JSON bootstrap, cookie flags, fresh administrator login/MFA, authorization denials, account security, administration, public SSR/assets/PDF and logout.
6. Enable the approved bounded scheduler, inspect attempts/backlog and verify one controlled authorized recipient. Monitor sanitized errors and audit records.

Rollback uses the previous application build and retained PHP reference where its prior runtime is available. The original Hostinger Node deployment did not execute PHP authentication, so reverting that artifact alone restores public pages, not working PHP authentication. Do not claim it as a working authentication fallback. Pause queue processing during rollback and preserve pending rows. Additive SQL tables remain; no automatic down migration or destructive recovery is allowed.
