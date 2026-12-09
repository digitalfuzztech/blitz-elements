# Local development and isolated MySQL

## Final Phase 2B: owner-approved local XAMPP mode

The owner authorizes **only local development/testing** on XAMPP MariaDB 10.4.32, `127.0.0.1:3306`, database `blitz_dev_test`, root with an empty password. This is a narrow local exception, never production guidance. No new user, grants, database server or manually prepared configuration is required.

```powershell
$env:BLITZ_LOCAL_XAMPP_TEST = '1'
# First use on a fresh empty schema only:
php backend/tests/mysql.php --isolated-data-approved --initialize-empty
# Subsequent runs, including independent-process concurrency regressions:
php backend/tests/mysql.php --isolated-data-approved
Remove-Item Env:BLITZ_LOCAL_XAMPP_TEST
```

The harness automatically creates private test.php, session/spool/upload directories and a verified-empty schema origin marker under `%LOCALAPPDATA%/BlitzElements/local-xampp-tests`, outside Git/webroot. It ignores root .env, runtime private.php, BLITZ_CONFIG_FILE and BLITZ_TEST_CONFIG_FILE in this explicitly opted-in mode. No external mail or provider call occurs. Fixtures are retained and use unique `example.invalid` identities; repeat runs do not reset/delete tables or rate limits.

Guards require Windows, exact host/port/schema/root/empty-password tuple, APP_ENV=test, TEST_DATABASE_ONLY=true and explicit data-write approval. Before writes, the connected database, root@localhost, MariaDB version, base directory `C:/xampp/mysql`, data directory `C:/xampp/mysql/data` and port must match. Existing tables require the verified-empty origin marker, expected migration table names and test-only identities; unknown schemas/tables/data fail closed. Server relocation/version/account-host changes require review, not automatic relaxed matching.

Test-only LocalTestPDO rejects cross-schema tables, database/user/grant changes, destructive SQL, repair/global operations and non-allowlisted statement types. Only expected `be_` table operations and selected read-only information_schema metadata are accepted. SQL and fixtures were reviewed for cross-database writes; none exists. No DROP DATABASE or system permission-table repair occurs. Database's constructor accepts an explicitly injected PDO for testing; production construction and Config::validate still require normal production credentials/security and do not load the local exception.

Restricted-account mode remains unchanged when BLITZ_LOCAL_XAMPP_TEST is absent: use the private file and dedicated schema grants described below, suitable for CI/staging. Never set the local flag there. Full baseline and evidence are in report 20. The previous missing-configuration instructions below are historical alternatives, no longer an owner action for this local mode.

## Existing Windows environment

Use installed Herd PHP 8.4, Node 24 and npm. `Get-Command php`, `php -r "echo PHP_BINARY, PHP_EOL;"`, `php --ini`, `php -m`, `node --version`, `npm --version`, `composer --version` identify actual binaries/config. If dependencies are absent, run `npm ci` and `composer install --working-dir=backend`; no dependency install was needed in Phase 2. Missing extensions must be enabled in the loaded PHP ini, then checked in CLI and web PHP separately. Do not assume changing a different php.ini affects Herd.

`npm run dev` runs frontend Vite. For the same-origin local PHP application, build with `npm run build:shared-hosting`, set a private backend configuration and use `npm run preview:php` (8081, existing dev router). PHP loads `BLITZ_CONFIG_FILE` or private.php/environment, not root `.env`. Follow `backend/config/config.example.php` without copying production credentials. `npm run preview:shared-hosting` is static-only and cannot verify API persistence. Existing Cloudflare build/preview remains separate.

## Database blocker and setup

A local port 3306 listener exists, but no verified test schema/user/server identity was supplied. No authentication or database query was attempted. First identify that service with its owner. Do not assume it is safe because it is local. If it is not a suitable development MySQL server, install MySQL Community Server through the official Windows installer/configurator only with owner approval; choose a loopback-only development instance/unused port and a separate service. No SQLite substitution, Docker requirement or system-wide installation is part of this phase.

Using an explicitly identified LOCAL development server's admin client (GUI or full path to mysql.exe), provision a dedicated empty schema/user. SQL below is a setup template only, not executed; choose a fresh private password interactively and never put it in committed SQL or command history. Use the actual host account selected by MySQL; localhost/127.0.0.1 account matching varies by server configuration.

```sql
CREATE DATABASE blitz_elements_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'blitz_test_runner'@'localhost' IDENTIFIED BY '<private locally chosen password>';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES, INDEX
ON blitz_elements_test.* TO 'blitz_test_runner'@'localhost';
```

Do not grant global privileges, GRANT OPTION, other schema access or production credentials. DDL grants are only for isolated initialization. Existing migrations contain CREATE/INSERT; no DROP/ALTER is required. On the intended local server, sign in as the test user and inspect read-only `SELECT DATABASE(),CURRENT_USER(),@@hostname,@@port` and `SHOW GRANTS FOR CURRENT_USER`. Record expected account/server identity privately. Confirm the schema has no unrelated data. Database naming alone is not evidence of isolation.

Copy `backend/config/test.example.php` OUTSIDE the repository, for example into a private local directory under the user's profile. Populate its blank fields, including expected CURRENT_USER/hostname and a private test password. Create separate existing writable session, spool and upload directories outside webroot/repository. Restrict Windows ACLs to the developer account where practical. Do not print or commit the completed file.

```powershell
$env:BLITZ_TEST_CONFIG_FILE = 'C:\Private\BlitzTests\test.php'
# First run only: refuses nonempty schema, then applies existing migrations.
php backend/tests/mysql.php --isolated-data-approved --initialize-empty
# Subsequent runs: checks ledger/checksums and retains unique fixture records.
php backend/tests/mysql.php --isolated-data-approved
Remove-Item Env:BLITZ_TEST_CONFIG_FILE
```

Use a real private path instead of the example. Test loader constructs Config directly from this file, ignoring inherited runtime DB variables/private.php. It refuses non-test environment, remote hosts, unexpected database/user pattern, SMTP, payment provider enablement, missing explicit marker/identity and credentials stored inside the repository. Before writes it checks selected schema, authenticated account, server hostname/port and grants limited to that schema. Both `blitz_elements_test` and legacy `blitz_test_*` names are allowed, with all other safeguards still mandatory.

No automatic database/table reset, truncate or delete exists. `--initialize-empty` refuses any tables; normal rerun requires an existing migration ledger. Unique fixtures and private spool messages remain for inspection; repeated runs grow this isolated schema. Cleanup is a separate owner-reviewed operation after re-verifying server/account/schema, or provision a new dedicated empty `blitz_test_*` schema/user/config. Never use production or broad cleanup SQL in this harness. Stop if collision, partial migration or checksum mismatch occurs; inspect and forward-repair manually.

## Validation and compatibility

Run typecheck, lint, frontend tests, backend checks, shared-host build/artifact checks and portfolio tests using package.json commands. Portfolio creates/cleans its own server and prints a temporary artifact path. MySQL suite tests migration rerun, seeded products, selected FK/index metadata, identity/recovery, two-business roles/invites and simulated verified-payment concurrency; workers need enabled proc_open and matching CLI PHP. External mail is spool-only; provider network calls are disabled.

No MySQL/MariaDB version is verified yet. Test InnoDB, utf8mb4, native prepares, UTC, composite foreign keys, GET_LOCK and information_schema behavior on the actual server. No SKIP LOCKED or MySQL-specific new schema was introduced. MariaDB SHOW GRANTS formatting/role grants may be rejected intentionally by the strict safety check; do not weaken it without reviewing equivalent account restrictions. Existing Migrator refuses ALTER/destructive SQL and partial reruns; preserve migration files unchanged.
