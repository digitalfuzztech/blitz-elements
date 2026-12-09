# Baseline verification report

Date: 2026-12-08, Windows PowerShell, workspace `D:\Programming\blitz\blitz-elements-main-codex`. No dependencies installed, migrations executed, remote database queried, provider called, commit/push or deployment performed. Documentation is the only intended tracked addition.

## Entry state and environment

`Get-Content AGENTS.md` confirmed Lovable history-preservation instructions. `git status --short` showed pre-existing `M src/routeTree.gen.ts`; preserved without hand edits. `git diff --numstat` emitted a CRLF warning and no substantive count. Build may regenerate this file; inspect final diff before any future commit.

| Command | Result |
|---|---|
| `node --version` | v24.13.0 |
| `npm --version` | 11.6.2 |
| `php --version` | PHP CLI 8.4.23 |
| `php -m` | PDO, pdo_mysql, mbstring, curl, fileinfo, openssl, sodium, session, JSON, hash and other modules available |
| `composer --version` | 2.10.2 using PHP 8.4.23 |
| `mysql --version` | Command not found on PATH; does not prove no server exists |
| `Get-Service *mysql*,*maria* -ErrorAction SilentlyContinue` | No matching service reported; remote/other installations unverified |
| `Test-Path backend/vendor/autoload.php` | True; no Composer install performed |
| `git ls-files '*lock*'` | npm, Bun and Composer lockfiles tracked; no changes made |

## Required validation

| Exact command | Exit / observation | Meaning |
|---|---|---|
| `npm run typecheck` | 0 | TypeScript passed |
| `npm run lint` | 1; 11,365 errors, 7 warnings | Failed; widespread Prettier CRLF errors and Fast Refresh warnings. No autofix applied |
| `npm run test` | 0; 11 passed, 0 failed/skipped | Frontend pure tests only |
| `npm run build:shared-hosting` | 0; packaged 49 public pages and platform shell | Local build/prerender passed; no deployment |
| `npm run test:shared-hosting` | 0 | 49 public routes twice, 14 shells twice, 6 redirects, 7 HTTP 404s, 3 API exclusions, 7 private-path denials, 84 assets; Node preview, not Apache |
| `npm run test:backend` | 0 | 63 PHP unit/security and 16 local PHP HTTP checks passed; explicitly no MySQL/provider integration verified |
| `npm run test:portfolio` | 1 initially | localhost:8082 connection refused; server prerequisite missing, not a passing test |

All npm commands emitted `Unknown env config "min-release-age"`; future npm compatibility warning, not a test failure itself. PowerShell redirected stderr displays NativeCommandError framing for this warning even when underlying command exits 0. Build output was inspected for warnings; no additional warning lines were found in captured build log. Raw logs for the first six parallel independent commands are under the OS temporary directory as `blitz-audit-{script-name-with-colon-replaced-by-hyphen}.log`; not committed and may be removed by OS cleanup. Shared-hosting test ran after build.

Portfolio follow-up: started `node scripts/preview-shared-hosting.mjs 8082`. Ran the unchanged `scripts/verify-portfolio.mjs` by absolute path from a dedicated OS temp working directory (`blitz-audit-portfolio`) so relative screenshot/report writes cannot overwrite tracked `docs/portfolio-integration` evidence. Exit 0. Inspected generated `checks.json`: eight widths (360–1920px) reported no overflow or broken images; all eight project pages returned 200 and dialogs opened/closed; animation changed continuously and reduced-motion animation was `none`; page errors were empty. Browser observations are not equivalent to formal assertions. No original portfolio artifacts intentionally modified. Stopped the local preview after verification.

## Database test blocker

Read `backend/tests/mysql.php`, `backend/src/Config/Config.php`, migration services and CLI before deciding not to run database integration. Required test environment, private spool, explicit isolated approval flag and provisioned `blitz_test_*` schema were not supplied/verified. No connection or migration attempted. PDO driver availability alone cannot satisfy isolation. Existing integration fixture script retains data rather than resetting tables. SMTP delivery, actual auth/persistence, concurrent authorization/renewal, provider callbacks and production database structure remain unverified.

## Inspection command record

Read-only inspection used `rg --files` (excluding generated/dependency directories), `rg --files -g AGENTS.md`, `rg -n` for placeholders/warnings, `Get-Content`/`Select-Object` for source, migrations, configuration examples, tests, package/build scripts and historical docs; `git status --short`, `git diff --numstat` and tracked lockfile inventory. One `rg docs/*.md` wildcard form was unsupported in this shell; explicit documentation paths were read subsequently. Some large terminal reads were truncated, so targeted follow-up reads supplied service/security/deployment detail. No private environment file contents were printed. Audit scope/limitations are stated in document 01; this report does not claim every binary asset or every UI path was manually validated.

## Recommended follow-up

Stage 2 must resolve lint and stale documentation, make portfolio harness startup/output reproducible, then establish isolated DB verification. Production readiness requires host/provider evidence and the acceptance matrix in document 13. Do not convert skipped or blocked checks into pass claims.

Final working-tree inspection: only the pre-existing `src/routeTree.gen.ts` modification and new `docs/saas-roadmap/` directory were reported. All 15 required Markdown filenames exist. `git diff -- src/routeTree.gen.ts` showed no substantive diff (line-ending warning only). No source code was intentionally edited. Generated build output and temporary test artifacts are outside the intended tracked deliverables.
