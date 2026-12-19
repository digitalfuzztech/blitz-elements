# Foreground development process lifecycle fix

This is a startup/shutdown bug fix, not a new development phase. Application, UI, backend authentication, database schema, private configuration and production hosting code were not changed for this fix. Existing uncommitted phase work was preserved.

## Root cause

`npm run dev` invokes `scripts/dev-foundation.ps1`. Previously, its healthy-server branch returned immediately, while its startup branch invoked `start-foundation.ps1`. That script used three `Start-Process -WindowStyle Hidden` calls with log redirection and `-PassThru` to start Vite, PHP and the mail worker. It checked readiness and then returned. No foreground wait, process-tree containment or terminal-lifetime cleanup owned those processes. The old stop script addressed only separately recorded PIDs.

## Corrected files

- `scripts/dev-foundation.ps1`: always invokes the blocking foreground launcher; no attach-and-return path.
- `scripts/start-foundation.ps1`: retains canonical ports 3001/8083, existing private selectors and read-only foundation database/migration/origin/key validation. Runs PHP, Vite and the existing mail loop in one application-owned Windows job and blocks until shutdown. Child output stays in the invoking terminal. No detached launches, hidden PowerShell windows, services or daemons. Port errors identify the exact port, PID and process name and leave the conflict untouched.
- `scripts/windows-dev-session.cs`: small native Windows Job Object supervisor loaded through PowerShell `Add-Type`. Sets `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`; each child is created suspended, assigned to the job, then resumed. This prevents an uncontained spawn race. Descendants inherit containment; the job handle is not inherited. Ctrl+C, a child failure, parent exit, startup failure or explicit disposal terminate the whole owned job. Abrupt owner death closes the last handle in the kernel, independently of graceful handlers. Failure to assign a child fails closed.
- `scripts/stop-foundation.ps1`: optional explicit stop now validates the foreground owner's command line/creation time and job identity before terminating the whole job. Verified legacy-record cleanup remains available. A stale record after abrupt termination is harmless and can be removed by this script; startup never treats it as a live service.

`package.json` required no additional change for this fix: its existing `dev` and compatibility `preview:php` commands both invoke `dev-foundation.ps1`. The historical `start-local.ps1`/`stop-local.ps1` pair was inspected but is not part of this npm command chain and was not invoked or rewritten.

The readiness probe connects over IPv4 with the canonical Host header and the existing five-second HTTP timeout. This avoids a Windows localhost IPv6 connection fallback consuming a shorter probe timeout; it does not change the API origin checks or accepted application origins. An initial shorter-timeout test build failed readiness and correctly stopped its job; only the corrected launcher is counted in the acceptance cycles below.

## Executed acceptance evidence

1. Verified ownership of two surviving Codex test servers by process command line, project working directory, explicit isolated configuration and listening ports 3002/57324. Stopped only those orphans. Canonical 3001/8083 were free before final testing. IDE language servers, Apache and MariaDB were excluded.
2. Ran **three complete cycles** of the final `npm run dev` implementation in foreground terminal sessions. Every cycle printed the foreground-ready message, kept its owner alive and terminal occupied, returned HTTP 200 for `/login` and the PHP session endpoint, then received a real Ctrl+C through the terminal. After every cycle: all three recorded children exited, ports 3001/8083 were released and localhost:3001 refused connections. The interrupted npm invocation can return a nonzero Ctrl+C exit code; this is not a startup failure.
3. Opened a dedicated new **actual Windows Terminal window** and ran `npm run dev` there. Verified its real `CASCADIA_HOSTING_WINDOW_CLASS` window, health and child identities, then closed that window with WM_CLOSE. Foreground owner and all three children exited, both ports were free, in **0.72 seconds**. The initial harness mistakenly targeted a `PseudoConsoleWindow` message window; that attempt was not counted as a terminal-close pass.
4. Opened another dedicated terminal and forcibly terminated only its verified foreground PowerShell owner. Kept the terminal window open until checking that all three children were dead and both ports were free: **0.73 seconds**. Only then closed the test window. This separately verifies kill-on-close cleanup without relying on console signals. The actual PhpStorm application was not closed from inside its active agent session; this forced-owner test covers abrupt process termination rather than claiming a literal IDE-close observation.
5. Port conflicts tested independently on **3001** (existing managed Vite) and **8083** (a deliberately owned temporary socket listener). Both returned a nonzero startup failure identifying the port, PID and name. The original listener survived the failed duplicate startup. The temporary socket fixture was then stopped.
6. Used the same supervisor for temporary isolated PHP/Vite processes on 57324/3002, with the existing isolated test database and existing fixtures. Both Internal Admin and Products Admin passed real browser password login, mandatory two-factor challenge, denial of administration before verification, authorized dashboard/role context and logout. No fixture provisioning, password reset, authenticator reset, schema/data maintenance or owner credential usage. Ordinary authentication/session/audit side effects were confined to the isolated test runtime. Stopped that entire test job afterward.
7. All three PowerShell scripts parsed; the C# supervisor compiled successfully; scoped `git diff --check` passed. No unrelated frontend/build/database suites were rerun for this orchestration-only change.

Private repeatable terminal/auth QA helpers and sanitized results are in `%LOCALAPPDATA%/BlitzElements/foundation`, including `test-lifecycle-terminal.py`, `lifecycle-terminal-close.json`, `lifecycle-forced-owner.json` and `lifecycle-auth-results.json`. They contain no owner passwords, SMTP secrets or authenticator secrets and are outside production packaging.

## Handover

Run **`npm run dev`** in the terminal you want to own the application. Leave it running while using **http://localhost:3001**; PHP remains on **http://127.0.0.1:8083**. Ctrl+C stops frontend, backend, worker and descendants together. Closing that terminal also stops them. If necessary, `powershell -NoProfile -File scripts/stop-foundation.ps1` stops the verified recorded session from another terminal.

At handover, all Codex application/test servers and workers are stopped; localhost:3001 is inaccessible. XAMPP/MariaDB remain under the owner's control. No commit, push, deployment, production access, owner database reset, credential/security-setting change or Phase 3 work occurred.
