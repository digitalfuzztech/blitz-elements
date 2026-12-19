# Hostinger production initialization after the Argon2 fix

These commands are prepared for a separately approved production operation. None was executed against production.

## Deploy the reviewed compatibility fix first

Keep the existing GitHub repository/branch and website settings: digitalfuzztech/blitz-elements, foundation/security-audit, Nitro Node.js Web App, Node 22, build npm run build, output .output, entry server/index.mjs and root ./.

The build packages private plain-JavaScript tools under server/operators inside the published artifact. Do not run old repository scripts/backend.ts paths on an artifact-only deployment. No PHP, tsx, source checkout or runtime npm install is required.

After reviewing the diff, the user may commit/push through their normal process and let Hostinger deploy. Confirm build output says the portable libraries/operators were packaged and native addons were absent. Keep existing production environment/key/SMTP settings.

## Safe runtime check before database initialization

Find the actual deployed artifact directory in hPanel. Its server/index.mjs and server/operators/backend.mjs must exist. Copy the Node 22 executable from the actual hPanel command; do not assume an SSH shell's default node is the website runtime.

From that artifact directory, with Node reporting 22.24.0:

    node server/operators/backend.mjs crypto:check

Expected: portable Argon2id passes with v=19/m=65536/t=3/p=1, without GLIBC_2.34 or native-module errors. This hashes/verifies random ephemeral data; it accesses no database and prints no password/hash. No Linux execution has been performed from the Windows development workstation.

The empty database cannot yet supply auth/session. Before initialization a sanitized 503 for missing tables is expected; do not substitute a fake anonymous response. Initialization is required before expecting Login navigation/form and HTTP 200 session JSON.

## Approved database initialization

Use a private production dotenv file outside the published artifact/public directories, readable only by the hosting account. Keep APP_ENV=production, APP_URL=https://blitzelement.com, actual DB_HOST/DB_PORT/DB_NAME/DB_USERNAME/DB_PASSWORD, the original configured MFA_ENCRYPTION_KEY and existing session/trust/SMTP settings. .env.production.example documents supported fields. DB_NAME is canonical; conflicting DB_DATABASE/DATABASE_URL settings fail. No VITE-prefixed secrets.

Replace PRIVATE_ENV and DB_TARGET below with actual paths/name. Hostinger-prefixed names are supported. Run read-only checks first:

    PRIVATE_ENV='/ACTUAL_PRIVATE_PATH/runtime.env'
    DB_TARGET='ACTUAL_PREFIXED_DATABASE'
    node --env-file="$PRIVATE_ENV" server/operators/backend.mjs config:check
    node --env-file="$PRIVATE_ENV" server/operators/backend.mjs db:check
    node --env-file="$PRIVATE_ENV" server/operators/backend.mjs migrations:plan
    node --env-file="$PRIVATE_ENV" server/operators/backend.mjs migrations:status

Confirm the exact target and expected empty/current ledger. Take/verify the appropriate backup and obtain write approval before:

    node --env-file="$PRIVATE_ENV" server/operators/backend.mjs migrations:apply --allow-write --backup-confirmed --production-approved --database="$DB_TARGET"

Then repeat migrations:status: all 001–014 must be complete with matching checksums. Do not delete ledger entries or improvise destructive recovery. Inspect the migration-seeded catalogue:

    node --env-file="$PRIVATE_ENV" server/operators/backend.mjs catalog:inspect

Products/permissions are seeded by the unchanged migrations; unfinished products/checkout remain closed. No startup/build auto-migration occurs.

## Approved administrator invitations

Provision only through these private idempotent commands:

    node --env-file="$PRIVATE_ENV" server/operators/backend.mjs admin:invite --role=internal_admin --email=admin@blitzelement.com --name="Blitz Internal Administrator" --allow-write --production-approved --database="$DB_TARGET"
    node --env-file="$PRIVATE_ENV" server/operators/backend.mjs admin:invite --role=products_admin --email=products@blitzelement.com --name="Blitz Products Administrator" --allow-write --production-approved --database="$DB_TARGET"
    node --env-file="$PRIVATE_ENV" server/operators/backend.mjs admin:inspect

Existing matching identities are reused without resetting passwords/MFA/permissions; conflicts require review. New identities remain pending until invitation activation verifies the email. Mandatory MFA remains. No plaintext or hardcoded password is seeded.

Keep SMTP smtp.hostinger.com:465/SSL, authenticated products@blitzelement.com, authorized registration@blitzelement.com sender alias and products@blitzelement.com reply-to. MAIL_SENDER_CONFIRMED=1 must represent real sender authorization. Real SMTP authentication/alias acceptance/delivery/receipt remain a separate verification gate.

Process queued invitations deliberately:

    node --env-file="$PRIVATE_ENV" server/operators/backend.mjs mail:process --allow-write --production-approved --database="$DB_TARGET"

This processes at most 20 persisted jobs then exits. Failures retain retry/attempt state; inspect rather than creating replacement identities. Invitation resend/revoke commands accept --invitation=EXACT_ID with the same explicit write/target/production flags.

## If SSH is unavailable

[Hostinger documents Node cron execution](https://www.hostinger.com/support/how-to-run-cron-jobs-for-node-js-websites-at-hostinger/). Confirm actual plan availability, Node executable, deployed artifact path and private env path in hPanel. Cron does not inherit website environment, uses UTC, permits one command up to 255 characters, and has a 30-minute cap.

Use the packaged private wrapper, not a public setup endpoint. Add to the private cron env:

    BLITZ_OPERATOR_AUTHORIZED=1
    BLITZ_OPERATOR_COMMAND_FILE=/ACTUAL_PRIVATE_PATH/one-time-command.json

The reviewed private JSON contains explicit arguments, for example:

    {"args":["migrations:apply","--allow-write","--backup-confirmed","--production-approved","--database=ACTUAL_PREFIXED_DATABASE"]}

First test with {"args":["crypto:check"]} or migrations:plan. The short cron command is:

    ACTUAL_NODE22_EXECUTABLE --env-file=ACTUAL_PRIVATE_ENV ACTUAL_ARTIFACT_ROOT/server/operators/operator.mjs

The wrapper adds no migration approval flags. Remove the one-time schedule/request after completion. For recurring bounded mail processing use server/operators/mail.mjs with BLITZ_MAIL_WORKER_AUTHORIZED=1 in the private scheduler env, after approval. No persistent daemon is required.

## Post-initialization browser check

GET https://blitzelement.com/api/v1/auth/session must return 200 application/json with anonymous stage and a real CSRF token. Confirm Login navigation/form, static assets/PDF, invitation activation, correct administrator dashboard, MFA, role denials and logout. Confirm no native-module/glibc errors in sanitized server logs. No operator files should be served as public URLs.

All production execution remains with the user. No production writes/deployment were performed during this fix.

