# Administrator provisioning

Preserve admin@blitzelement.com as internal_admin with /admin/internal and products@blitzelement.com as products_admin with /admin/products. Internal administrators do not gain products permissions. Existing accounts are reused without resetting passwords, MFA, contacts or roles; conflicting identities fail for operator review.

For Hostinger's artifact-only publication, use [the packaged operator initialization procedure](hostinger-production-initialization.md). Its server/operators/*.mjs commands replace the source scripts/backend.ts paths below on that host; no TypeScript loader/source checkout is required.

## Production invitation activation

After production-write approval, with the actual prefixed database and private runtime file:

    node --env-file=/PRIVATE/runtime.env --experimental-strip-types scripts/backend.ts admin:invite --role=internal_admin --email=admin@blitzelement.com --name="Blitz Internal Administrator" --allow-write --production-approved --database=ACTUAL_PREFIXED_DATABASE
    node --env-file=/PRIVATE/runtime.env --experimental-strip-types scripts/backend.ts admin:invite --role=products_admin --email=products@blitzelement.com --name="Blitz Products Administrator" --allow-write --production-approved --database=ACTUAL_PREFIXED_DATABASE

Invitation activation verifies possession of the email token and still requires MFA enrollment. No plaintext password is seeded and no public provisioning endpoint exists. Production requires approved SMTP; queued invitations persist if transport delivery fails. Inspect pending invitation and delivery state before explicitly resending; do not create replacement users because SMTP failed.

    node --env-file=/PRIVATE/runtime.env --experimental-strip-types scripts/backend.ts admin:inspect
    node --env-file=/PRIVATE/runtime.env --experimental-strip-types scripts/backend.ts invitations:resend --invitation=EXACT_ID --allow-write --production-approved --database=ACTUAL_PREFIXED_DATABASE
    node --env-file=/PRIVATE/runtime.env --experimental-strip-types scripts/backend.ts invitations:revoke --invitation=EXACT_ID --allow-write --production-approved --database=ACTUAL_PREFIXED_DATABASE
    node --env-file=/PRIVATE/runtime.env --experimental-strip-types scripts/backend.ts mail:process --allow-write --production-approved --database=ACTUAL_PREFIXED_DATABASE

These commands are prepared, not executed or release-approved. The CLI prints safe identifiers/status, never invitation tokens. Resend rotates tokens and invalidates obsolete pending encrypted deliveries.

## Other operator tools

    npm run backend -- identity:invite --definition=C:\PRIVATE\identity.json --allow-write --database=EXACT_DATABASE
    npm run backend -- admin:local-provision --definition=C:\PRIVATE\local-admin.json --allow-write --owner-transition-approved --database=blitz-new-dev-testing

identity:invite preserves central business/member allocation and idempotency. Local provisioning additionally requires the exact Windows XAMPP owner-development boundary and operator assurance. It is not a production pathway. The approved owner transition applied only 013/014 and native cutover checks; both administrators already exist and were deliberately not provisioned/reset.

Product catalogue and role/permission defaults are seeded through migrations. catalog:inspect is read-only. plan:create/configure retain disabled/non-purchasable states and append-only snapshots; they do not launch checkout.

Hostinger documents scheduled Node commands, but actual account paths, cron availability and SSH access still need confirmation. If SSH is unavailable, a reviewed one-time hPanel Node cron job may execute these private CLI commands, with an explicit private env file. Remove the schedule after completion. Do not substitute a public setup endpoint.

For the 255-character cron limit, scripts/operator.mjs dispatches a reviewed JSON argument array stored outside the deployed repository. Set BLITZ_OPERATOR_AUTHORIZED=1 and BLITZ_OPERATOR_COMMAND_FILE to its absolute private path in the scheduler environment. Example private request:

    {"args":["migrations:apply","--allow-write","--backup-confirmed","--production-approved","--database=ACTUAL_PREFIXED_DATABASE"]}

Schedule the same Node/env-file command documented for mail, replacing scripts/mail.mjs with scripts/operator.mjs. The wrapper adds no write/backup approval flags; they must be reviewed explicitly in the private request. First verify with migrations:plan or admin:inspect. Remove the one-time schedule and private request after completion. No production operator request was executed.

