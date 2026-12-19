# Hostinger HTTPS reverse-proxy compatibility

This correction changes only request transport verification. No database migration,
provisioning, password/key change, frontend change or production write is needed.
The existing deployment settings remain Node 22, `npm run build`, `.output`,
`server/index.mjs`, root `./`. Deployment is left to the operator.

## What the adapter actually exposes

The installed srvx Node adapter retains the raw `IncomingMessage` at
`request.runtime.node.req`. The application passes this Request directly to the
native API. The Node 22 production artifact tests confirm the raw object,
immediate socket peer and accepting `net.Server.address()` survive bundling.
The [srvx handler documentation](https://srvx.h3.dev/guide/handler) documents
this raw request interface. The reconstructed Request URL alone is not TLS proof;
direct TLS is checked using the actual `TLSSocket.encrypted` property.

TCP listeners return an address object. Unix listeners return a path; on Linux
we additionally verify that the exact path is an actual filesystem socket.
Windows named pipes return a string too, and are deliberately rejected by Unix
trust. The Hostinger listener banner supplied by the operator is consistent with
a Unix socket, but does not prove the production request metadata, permissions,
proxy identity or forwarding contract. Those remain hosting confirmation gates.

## First deployment: bounded diagnostics only

Keep `APP_ENV=production` and `APP_URL=https://blitzelement.com`. Keep all existing
DB, SMTP and encryption settings unchanged. Set this **runtime** variable:

```dotenv
PROXY_DIAGNOSTICS=1
```

Do not enable Unix trust yet. After the operator deploys the reviewed correction,
request `/api/v1/auth/session` and inspect private runtime logs for
`event=blitz_proxy_transport`. A failing JSON response is expected until the
transport is verified. Logs show the decision, incoming URL protocol, presence of
real Node metadata, actual encrypted socket state, private/configured immediate
peer address, listener kind/path, Unix proof stage, socket UID/GID/mode,
filesystem safety, and sanitized protocol/host header state. Unknown public peer
addresses and noncanonical hosts are redacted. No request paths, queries,
authorization, cookies, client IP chains, credentials, tokens or account data are
logged. At most 12 records per process, at least five seconds apart, within ten
minutes of its first diagnostic request. Restarting a process restarts its budget.
Disable diagnostics after verification. There is no public diagnostic endpoint.

If `nodeIncomingMessage=false` or the listener is unknown, stop: do not enable
compatibility based on headers or the startup banner. Supply sanitized transport
records and Node/Nitro versions for adapter investigation.

## TCP mode

Use only the exact immediate proxy peer addresses confirmed by Hostinger:

```dotenv
TRUSTED_PROXY_IPS=HOSTINGER_CONFIRMED_EXACT_IP_LIST
```

The comma-separated setting accepts IP literals, not wildcard/CIDR/hostnames.
Hostinger must ensure this peer is exclusively a trusted proxy and sanitizes the
headers; shared loopback TCP alone does not prove local process isolation. For
HTTPS forwarding, `X-Forwarded-Proto` must be exactly `https`. The raw Host or
optional `X-Forwarded-Host` must equal `blitzelement.com`. A valid
`X-Forwarded-For` chain is bounded to 32 IPs/4096 characters and processed from
the right, skipping only configured trusted proxies. Missing client metadata or
a chain containing only trusted proxies is denied; visitors are not assigned a
shared proxy/unknown rate-limit bucket. Arbitrary untrusted peers cannot claim
HTTPS using forwarded headers, even when the adapter reconstructs an HTTPS URL.

## Unix mode: Hostinger confirmation required before enabling

Ask Hostinger to confirm all of the following for this specific application:

1. The exact accepting Linux socket path and application UID. Confirm diagnostic
   `listener` matches, `nodeIncomingMessage=true`, and no TCP peer is present.
2. Socket ownership/mode, all parent directory ownership/modes, ACLs and any
   dedicated group membership. Only the intended hosting proxy and trusted
   application owner/root may access or replace this socket; no other hosting
   accounts or untrusted same-UID processes may connect. A shared proxy group
   must not contain unrelated tenants. Standard Node exposes no portable peer
   credentials API here, so code cannot independently authenticate LiteSpeed or
   inspect hosting ACL/group membership. This confirmation is mandatory.
3. LiteSpeed strips/overwrites client `X-Forwarded-Proto` based on the real outer
   HTTPS connection, validates/preserves canonical Host (or overwrites
   `X-Forwarded-Host`), and writes a single validated client IP to `X-Real-IP` or
   `X-Forwarded-For`. Choose exactly the confirmed header; there is no fallback.
   Sanitization must apply to every ingress, including CDN bypass/direct hosting
   IP traffic, IPv6 and aliases. HTTP must not acquire `https` from a client header.

[Hostinger's CDN guidance](https://www.hostinger.com/support/hostinger-cdn-visitor-ip-addresses-in-logs-and-analytics/)
describes forwarding headers but explicitly warns that direct hosting-IP traffic
can bypass CDN validation. It does not establish the required LiteSpeed-to-socket
contract. Do not enable Unix mode based solely on this generic documentation.

After all confirmations, configure runtime values:

```dotenv
TRUSTED_PROXY_UNIX_SOCKET=ACTUAL_VERIFIED_ABSOLUTE_LISTENER_PATH
TRUSTED_PROXY_UNIX_HEADERS_VERIFIED=1
TRUSTED_PROXY_UNIX_CLIENT_IP_HEADER=x-real-ip
# Only if needed and explicitly confirmed to be a dedicated trusted proxy group:
# TRUSTED_PROXY_UNIX_GID=ACTUAL_VERIFIED_NUMERIC_GID
```

The reported candidate path is
`/usr/local/lsws/extapp-sock/blitzelement.com:_.sock`; verify it against actual
request diagnostics rather than copying it unquestioningly. These settings do
not bind, chmod or change the listener; retain Hostinger's existing launch/PORT
configuration. Leave TCP trust unset unless TCP proxies are independently verified.

The runtime requires Linux, actual raw Node metadata, an accepting live Node
server with exactly this absolute socket path, no TCP peer, and a nonsymlink
filesystem socket. Socket and ancestors must belong to root or this application
UID. Other-writable sockets/ordinary directories are rejected. Group-write is
allowed only for the explicitly confirmed GID. Root-owned sticky ancestor
directories are allowed with ownership checks on descendants. Parent symlink
owners and original/resolved paths are checked. These mode checks supplement,
rather than replace, the ACL/proxy confirmation. A world-writable socket is
rejected even with the flag. Ask Hostinger to provide secure socket isolation;
do not weaken checks or modify shared system permissions.

The flag attests both verified isolation and the header contract. It alone cannot
establish trust. The selected client-IP header must contain exactly one valid
non-unspecified IP. A comma-separated chain is rejected in Unix mode: ask the
provider to expose a sanitized single-IP field. Protocol must be exactly `https`;
Host must exactly match the application origin. Missing metadata fails closed.

## Operator verification after approved deployment

1. Verify anonymous `GET https://blitzelement.com/api/v1/auth/session` returns
   HTTP 200 JSON, an anonymous stage and genuine CSRF token. Do not paste token
   values into reports. Verify Secure/HttpOnly/SameSite cookies privately.
2. Submit deliberately spoofed protocol/host/client-IP headers to the public
   HTTPS origin. The provider must overwrite them; verify canonical bootstrap
   still works. Test plain HTTP with spoofed `X-Forwarded-Proto: https`; it must
   be redirected by the hosting edge or rejected, never authenticate over HTTP.
   Confirm the same protection for direct-origin ingress with Hostinger.
3. Verify Login navigation and form, existing activation links, real password/MFA
   login, correct role-separated dashboards, logout, remember/trust and sensitive
   operations requiring a fresh factor. Do not recreate identities or reset MFA.
4. Confirm distinct verified client-IP buckets through private diagnostics/audit
   with Hostinger (do not log raw client identities). Disable PROXY_DIAGNOSTICS.

If checks fail, unset the Unix settings and return to fail-closed transport while
Hostinger resolves the contract. Application rollback uses the previous artifact;
no database rollback, migration or credential change is involved. Do not use an
HTTPS bypass as recovery.

## Local regression evidence and reproduction

Run Node 22 build, then `node --experimental-strip-types scripts/test-proxy-artifact.ts`.
This production-mode probe uses an unreachable port for its synthetic database
configuration: accepted HTTPS intentionally reaches sanitized `service_unavailable`,
not a fabricated session. It verifies real certificate-checked TLS proxying, raw
TCP metadata, spoofing/HTTP/protocol/host/client-IP rejection and bounded logs.
On Windows, a real named pipe proves absent peer plus flags does not establish
Unix trust. On Linux the same probe tests an actual private Unix socket and then
rejects its world-writable mode. **The Linux branch has not been run here**:
this workstation has no Linux/WSL/Docker runtime. Real Hostinger socket isolation,
header rewriting and production login remain unverified until operator checks.

Real session/authentication browser tests use only the guarded isolated database:

```powershell
$env:BLITZ_TEST_CONFIG_FILE = Join-Path $env:LOCALAPPDATA 'BlitzElements/typescript-migration/test.json'
$env:BLITZ_MIGRATION_TEST_AUTHORIZED = '1'
npm exec --yes --package=node@22 -- node --import tsx scripts/test-auth-artifact.ts --https-proxy --identity --products --public --peer
npm exec --yes --package=node@22 -- node --import tsx scripts/test-auth-artifact.ts --https-proxy --trusted --remember --peer
```

Test-only TLS keys and copied fixture configuration are temporary outside the
repository and removed on completion. The browser ignores only the local test
certificate; Node probes explicitly trust that test certificate. Neither changes
application/SMTP/production TLS validation. These tests require an OpenSSL binary
(`BLITZ_TEST_OPENSSL` can select it); normal development requires no extra proxy.

Actual checks on 2026-12-19: 32 TypeScript tests and 224 PHP reference checks passed;
both typechecks passed; lint has zero errors and seven existing warnings; full
and runtime npm audits report zero findings. Node 22.24.0 builds and the artifact
transport probes passed. Real isolated-database browser checks passed for both
administrator dashboards, login/MFA/logout, CSRF denial, activation/recovery/reset,
contact verification, remember/trust, fresh-factor enforcement, separate verified
client-IP buckets, 49 public/portfolio routes, print/PDF/assets and responsive
layouts. Session-authority artifact regressions passed. No live SMTP was used in
this task; production invitations were already confirmed by the operator.

Changed runtime files are `src/backend/request-security.ts` and the new
`src/backend/proxy-transport.ts`. Test changes are
`tests/request-security.test.ts`, `scripts/test-auth-artifact.ts`, the new
`scripts/test-proxy-artifact.ts` and `scripts/test-tls-proxy.ts`, plus test inclusion
in `tsconfig.backend.json`. Configuration/documentation changes are the sanitized
`.env.production.example`, this runbook, `hostinger-production-deployment.md`,
`backend-migration-verification.md` and `backend-migration-coverage.md`.
Dependencies, SQL, private environment, frontend and process launchers are unchanged.
