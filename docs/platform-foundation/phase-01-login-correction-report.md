# Phase 1 manual login correction

## Reproduced failure

The owner reported “Refresh the page and try again.” This is Session::verifyCsrf's 403 response, before database lookup/password verification. Both older localhost:3000 and foundation localhost:3001 servers were running. Both used the host-only cookie `blitz_session`, path `/`, but separate PHP session directories. Cookies are scoped by hostname/path, not port. A request on one port replaced the other application's cookie; strict PHP session handling then created different CSRF state.

Reproduction used one browser/request context: GET 3001/auth/session, visit 3000/auth/session, then POST to 3001 with the original CSRF token. Actual result before correction: HTTP 403 csrf_failed. This reproduces a concrete cause of the owner's reported error; their historical browser network trace was not available.

## Correction

Development cookies now have a stable name derived from APP_URL and DB_NAME. Production retains its existing secure cookie name/settings. CSRF still requires both exact Origin and current token. No automatic retry bypass was added. The Vite development server redirects only its own 127.0.0.1 host/port to the corresponding localhost URL, avoiding the other known exact-Origin failure. No arbitrary redirect destination is accepted.

The request lifecycle now remains: HTML/hydration → same-origin session/CSRF → session cookie → credential POST through Vite proxy → PHP CSRF check → identifier/user query → Argon verification → restricted session → mandatory enrollment/challenge → rotated application session → authorized dashboard. Login submission remains disabled before hydration/session initialization.

## Owner database and accounts

blitz-new-dev-testing already existed and contained zero tables. It was inspected before adoption. Migrations 001–010 were applied; database default is utf8mb4_unicode_ci. No prior database was migrated/reset/reseeded. The two requested administrative identities were seeded with hashed initial credentials supplied through STDIN, not application source. Their roles are explicit DB assignments.

Mailbox ownership is not verified: contacts.verified_at remains NULL and be_contact_assurance records local_operator. Authentication accepts this exception only for the explicitly authorized Windows-local owner development database. It cannot authorize production. Real mailbox verification requires approved SMTP and a single-use verification link; local capture is not accepted as ownership proof.

## Browser acceptance

Both actual seeded accounts passed 12 persistent-browser groups: normal form credential entry, deliberate cross-port request interleaving, invalid-password generic rejection, MFA enrollment/TOTP, role dashboard, refresh, logout and subsequent recovery-code challenge. The profile persists across runs, rather than relying exclusively on fresh browser contexts. At the end, authenticated self-service MFA reset left both accounts unenrolled so the owner can enroll their own authenticator. Initial passwords remain unchanged.

Password change/recovery were verified through eight real-browser groups against separate administrative fixtures in the isolated Phase 2 database. The changed password survived fresh login/refresh and recovery retained MFA. Both actual seeded accounts' recovery requests also reached the owner database outbox and were delivered by the running worker into private branded local capture, without changing their passwords. Re-running owner-seed preserved both stored hashes byte-for-byte. This is not a claim of real SMTP delivery.

Use only http://localhost:3001/login. Backend: http://127.0.0.1:8083. Owner startup: powershell -NoProfile -File scripts/start-foundation.ps1; stop uses scripts/stop-foundation.ps1. Neither startup nor worker runs the seeder or resets the database.
