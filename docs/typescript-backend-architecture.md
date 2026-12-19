# TypeScript backend architecture

Native API requests enter src/server.ts before TanStack SSR and dispatch through src/backend/api.server.ts. The framework server-only boundary prevents client imports. React 19, TanStack Start/Router, Nitro, Vite, Tailwind and existing UI routes remain. The production target is Node 22, with one HTTP server and same-origin APIs.

Verified installed versions: React 19.2.8, TanStack Start 1.170.1, Router 1.171.0, Nitro 3.0.261211-rc, Vite 8.4.4, Tailwind 4.3.3, mysql2 3.27.0, hash-wasm 4.13.0 (Argon2id in bounded Node workers), bcryptjs 3.0.3, libsodium-wrappers 0.8.4, otplib 13.6.0, Nodemailer 10.6.7, Zod 4.6.7 and file-type 22.4.0. Native node-argon2 was removed for CloudLinux compatibility; see hostinger-argon2-compatibility.md. package-lock.json records the complete graph; Nitro remains a prerelease dependency.

## Modules

| Responsibility | Native implementation |
|---|---|
| Runtime configuration and MySQL pooling | config.ts, database.ts |
| Ordered immutable SQL migrations | migrations.ts |
| Cookies, bounded input, proxy trust, errors, throttles | cookies.ts, http.ts, request-security.ts, rate-limits.ts, validation.ts |
| Central login, MFA, CSRF, context, sessions | api.server.ts, crypto.ts, authority.ts |
| Password/security/contact operations | account.ts, identity.ts |
| Trusted devices and remember policies | trusted-devices.ts, api.server.ts |
| Administration, permissions, audit and notifications | administration.ts, admin-common.ts, admin-reads.ts, admin-writes.ts |
| Provisioning and identifier allocation | provisioning.ts, identifiers.ts |
| Catalogue, plan snapshots and entitlements | products.ts, entitlements.ts |
| Legacy domain policy and business membership | domain-policy.ts, platform.ts |
| Task Manager domain services | task-manager.ts |
| Internal payment reconciliation and provider foundations | payments.ts, integrations.ts |
| SMTP, templates and persistent encrypted queue | mail.ts |
| Private operator commands | scripts/backend.ts |

SQL retains mysql2 promise pooling, pinned transactions and bounded retries only for rollback-safe allocation. Connections are released in finally. Migration advisory locking uses a pinned connection and the same PHP lock name. No ORM or second HTTP server was added.

## Sessions and compatibility

013 creates be_browser_sessions for hashed browser tokens, CSRF state and central session links. 014 creates be_auth_authority with role and permission fingerprints. Role/permission changes invalidate native authority; current membership/status/session versions are also checked. Production cookies are Secure, HttpOnly, SameSite=Lax and __Host scoped. Development cookie names isolate origin/database realms.

Password login and MFA rotate browser state. Trusted-device login has lower assurance and cannot authorize fresh-factor operations. TOTP replay steps and single-use recovery tokens/codes are locked and consumed in SQL.

PHP-generated Argon2id and historical bcrypt verification pass interoperability tests. Secretbox preserves base64(nonce24 + authenticated ciphertext) with the original base64 key32. No existing key is replaced. PHP file sessions are deliberately not imported: cutover requires one fresh sign-in, preserving accounts, hashes, MFA and recovery codes.

The approved local transition applied 013/014 after a verified restored backup. Default npm run dev now uses native Vite/API with the existing Windows foreground Job Object ownership model. No PHP process is required; dev:legacy:php is an explicit rollback/reference. Native configuration is external via BLITZ_NATIVE_ENV_FILE, with a Windows development-only owner.json fallback. Native composition disables the installed Start dotenv hook because it bypasses Vite envDir=false and mixes legacy repository aliases into process.env.

## Release boundaries

Central and administrator HTTP operations have native dispatch. Unfinished checkout, product execution, provider webhooks and legacy setup remain denied. Domain ports are retained for parity without launching features. Task-domain tests exercise actual SQL authority below the readiness gate; production uses Platform.authorize, which enforces readiness.

Task attachment detection uses maintained file-type plus bounded text validation instead of PHP libmagic. Tested PDF/image/text and unsafe-content cases pass; obscure MIME heuristic equivalence remains a review item. Existing stored attachment names/data are preserved.

Runtime process.env supplies secrets; VITE keys are never used. Only exact configured proxy peer IPs can supply forwarded protocol/host/client IP. Production requires HTTPS and the canonical host. Hostinger's actual proxy allowlist still needs verification.

SMTP delivery and database acknowledgement cannot guarantee exactly-once delivery after an SMTP-accepted/process-crash boundary. Atomic claims prevent concurrent normal delivery; attempts, retry limits, expiry, payload encryption and cleanup remain persistent. No unmanaged worker is required.

