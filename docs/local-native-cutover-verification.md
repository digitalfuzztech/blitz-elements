# Controlled local native backend cutover verification

The user approved this local transition on 2026-12-19. Only blitz-new-dev-testing received additive migrations 013/014. No production modifications, deployment, commit, push or Phase 3 work occurred.

## Backup and owner preservation

Private directory:

    C:\Users\Aashish Risal\AppData\Local\BlitzElements\backups\owner-cutover-20261219T081334350Z-oEjlLl

Files: blitz-new-dev-testing.sql (140,186 bytes), verified-backup.json and cutover-result.json. NTFS inheritance is disabled and access restricted to the current Windows account and SYSTEM. The SQL contains private records; keep it outside Git/public directories.

The full dump includes tables/data/triggers and requests routines/events; this source has no routines/events/views requiring additional handling. It restored into the newly created isolated database:

    blitz_owner_restore_20261219081335265_bbf33c

Restoration matched all 62 original tables, their structures/data, and 13 triggers. The original count includes the ledger; after two additive tables there are 64 total tables (63 application tables plus ledger). The owner remained unchanged during backup/restore. The restoration database is retained; no destructive cleanup/drop was authorized or performed. Do not use it as a fixture target.

Before migration, 001–012 matched their stored raw checksums and completed step counts, with exactly 013/014 pending. The native runner applied only those two CREATE TABLE statements. All 14 ledger entries, 63 declared tables, 114 declared indexes, 98 foreign-key relationships and 26 CHECK expressions pass verification. Original ledger entries and triggers were unchanged.

Immediately after DDL every original non-ledger table/schema/record matched the pre-migration snapshot exactly. Subsequent read-only comparison against the restored database confirmed all 519 original records remain intact. Anonymous application smoke checks add only native browser state/rate entries; they do not alter existing account data.

Both administrators retain passwords/hashes, roles, status, contacts/profile, permissions, MFA and recovery records. Both existing MFA envelopes decrypt with the preserved original key. No administrator was reseeded, no password/authenticator was reset, and no recovery code was consumed.

Actual owner password/MFA login remains MANUAL: no owner credentials or fresh authenticator codes were supplied or entered.

## Native development and environment

npm run dev now starts the native backend at http://localhost:3001. Windows retains foreground Job Object supervision, suspended child assignment and ancestor identity watches. No PHP server/port/proxy/mail loop or detached application worker is required. npm run dev:legacy:php explicitly opts into the retained reference workflow.

Private runtime configuration is %LOCALAPPDATA%\BlitzElements\native\owner.json, selected automatically only for Windows development, or explicitly with BLITZ_NATIVE_ENV_FILE. JSON and dotenv files must be absolute/outside the project; explicit process variables win. Isolated tests bypass the owner file; production does not auto-load it. VITE-prefixed fields are rejected from private native configuration.

An initial owner smoke test failed closed because TanStack's installed environment plugin reads config.root/.env independently of Vite envDir. The retained repository file supplied a stale DB_DATABASE alias. Native composition now excludes precisely that dotenv hook and disables Vite dotenv loading; all other framework plugins remain. No repository credential file was overwritten. A follow-up owner JSON bootstrap passed.

The existing SMTP password was copied privately from the matching existing ignored reference without enabling delivery. Local MAIL_TRANSPORT stays spool, and no automatic mail worker starts. Use the bounded mail:process command deliberately. Real SMTP login, sender alias acceptance, delivered message and receipt have NOT been verified.

## Regression evidence

| Scope | Result |
|---|---|
| Node 22 unit/frontend/security/config tests | 25 passed, zero failures |
| PHP compatibility unit/security checks | 224 passed, no DB/provider calls |
| Strict app/backend typechecks | Passed |
| Lint | Zero errors; seven pre-existing fast-refresh warnings |
| npm ci and Node 22 npm run build | Passed |
| npm audit | Zero vulnerabilities |
| Isolated migration/schema/locking/rollback/concurrency | Passed on blitz_typescript_migration_test |
| Isolated identity, invitations, recovery/reset/contact | Passed |
| Isolated trust, MFA reset/recovery codes/password, session authority | Passed |
| Isolated administrator/UI/tenant/release boundaries | Passed |
| Isolated Task/Platform/entitlement/payment/queue concurrency | Passed |
| Node 22 artifact browser variants | Products/identity, trust/remember/public, enrollment, recovery and authority tests passed |
| Public/portfolio/PDF | 49 paths plus print, PDF magic, assets, metadata, 404 and responsive widths passed |
| Windows npm run dev lifecycle | Three Ctrl+C cycles, terminal closure, forced supervisor and forced npm-owner death passed |
| Persistent owner verification | Backup/restore, migration preservation, private key/MFA compatibility and anonymous bootstrap passed; actual login manual |

Lifecycle tests use genuine headless Windows ConPTY consoles and Job Objects. They stop only the console/job created by the test, never XAMPP/MariaDB. Initial environment failures and test typing issues were corrected; no migration repair, data restoration or account reset was performed.

All security-mutating fixtures remain in blitz_typescript_migration_test. The restored owner copy is used read-only for preservation comparison. No destructive or fixture operations target the persistent owner database.

## Manual handover and boundaries

1. Keep XAMPP MariaDB running manually.
2. Run npm run dev in the owning PhpStorm terminal.
3. Open http://localhost:3001 and sign in with each existing account and authenticator.
4. Verify the correct dashboard, navigation, security/trusted-device policies and logout.
5. Press Ctrl+C or close the terminal and confirm the URL becomes inaccessible.

A fresh sign-in is expected because PHP file sessions are not imported. Existing credentials, MFA and recovery codes remain.

PHP rollback: stop the native session and run npm run dev:legacy:php. Keep the additive tables unused; do not remove ledger entries/drop tables or restore over the owner automatically. Database restoration requires separate explicit approval and a reviewed recovery plan.

Hostinger remains unchanged: Node 22 Nitro, npm run build, .output, server/index.mjs. Needed hPanel information: actual Node cron prefilled executable/command, account-specific deployed script/env paths, SSH availability, exact proxy peer addresses/trust topology and database connectivity. No account path is guessed. SMTP additionally needs controlled authentication/alias/delivery/receipt confirmation.

Final process audit after all testing: zero listeners on 3001, 3197, 3199, 8082 or 8083; zero application Node/PHP/worker processes; zero foreground application supervisors. MariaDB remains running and was not stopped. All Codex-started application sessions/consoles are closed. The owner smoke also passed with stale legacy-proxy flags deliberately inherited: native startup clears them and still needs no PHP.

