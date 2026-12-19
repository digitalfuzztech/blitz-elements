# Database migration guide

## Isolated integration database

Only blitz_typescript_migration_test is authorized for fixtures. The private JSON file is outside Git at %LOCALAPPDATA%/BlitzElements/typescript-migration/test.json. It selects APP_ENV=test, 127.0.0.1:3306, root with its existing blank password and the exact isolated name.

    $env:BLITZ_TEST_CONFIG_FILE = Join-Path $env:LOCALAPPDATA 'BlitzElements/typescript-migration/test.json'
    $env:BLITZ_MIGRATION_TEST_AUTHORIZED = '1'
    npm run test:native:database
    npm run test:native:identity
    npm run test:native:services
    npm run test:native:tasks

The dedicated loader requires Windows/local execution, explicit authorization and the exact tuple. Every connection confirms DATABASE(), root@localhost, MariaDB 10.4.32 and XAMPP paths. Ordinary runtime configuration does not accept this test root exception. A SQL firewall denies cross-schema writes, USE, destructive DDL, privilege operations and global configuration. No MariaDB system-table repairs or grants are performed.

All 14 migrations pass. Original 001–012 raw bytes/checksums are unchanged. 013 and 014 are additive. Tests verify PHP checksum agreement, ledger completeness, safe rerun, 63 declared tables/columns, 114 indexes, 98 FK relationships, 26 CHECK expressions, trigger presence, role seeds, FK denial, lock contention, checksum/partial rejection, rollback and concurrency. CHECK comparison preserves boolean grouping and literals while accepting MariaDB formatting and De Morgan rewrites. Hostinger MySQL execution remains pending.

## Operator commands

Supply environment privately at execution time. The CLI does not automatically load repository .env.

    npm run backend -- config:check
    npm run backend -- db:check
    npm run backend -- migrations:plan
    npm run backend -- migrations:status
    npm run backend -- catalog:inspect

For Node 22 installations without development dependencies:

    node --env-file=/PRIVATE/runtime.env --experimental-strip-types scripts/backend.ts migrations:status

After separate approval and a tested backup:

    node --env-file=/PRIVATE/runtime.env --experimental-strip-types scripts/backend.ts migrations:apply --allow-write --backup-confirmed --production-approved --database=ACTUAL_PREFIXED_DATABASE

Hostinger-prefixed names are accepted. No migrations run during build/startup. Ledger checks stop on unknown versions, mismatched checksums, incomplete steps or schema collisions. MySQL DDL can commit individually: never delete a ledger entry or edit historical SQL to hide partial application. Stop and review the actual schema.

## Approved owner transition completed

blitz-new-dev-testing retains complete matching 001–012. On 2026-12-19 the user approved and the native runner applied only these additive changes after full backup/restore verification:

| Migration | Schema change |
|---|---|
| 013_node_browser_sessions.sql | New browser-session persistence, token/expiry indexes and central-session relationship |
| 014_native_session_authority.sql | New role/permission authority snapshots linked to central sessions |

Both tables now exist and all 14 ledger entries/checksums are verified. Every pre-existing non-ledger schema/record and original ledger entry was preserved. The read-only post-smoke comparison confirms 519 original records intact. See local-native-cutover-verification.md for exact backup/restore locations and results.

For any future owner migration, stop application writes/workers, take a private full backup including triggers/ledger, preserve the original key/uploads, verify restoration separately, review SQL and obtain explicit write approval. The reviewed generic CLI form is:

    node --env-file=C:\PRIVATE\owner.env --experimental-strip-types scripts/backend.ts migrations:apply --allow-write --backup-confirmed --owner-transition-approved --database=blitz-new-dev-testing

The controlled cutover used scripts/cutover-owner-database.ts to require verified backup evidence and exact pre/post snapshots before invoking applyMigrations. It intentionally refuses to repeat this transition once 013/014 exist. Do not provision/reset the administrators. Fresh sign-in/MFA remains for manual verification.

Rollback selects the retained PHP reference and previous application build. Additive tables may remain unused; do not drop/truncate them. Any data restoration requires a separately approved backup/recovery procedure.

