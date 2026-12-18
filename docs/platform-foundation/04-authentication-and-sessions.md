# Authentication And Sessions

CentralAuth implements password → restricted session → mandatory MFA → rotated application session. Both login endpoints use this flow and ignore submitted roles. Legacy token/verification/invitation endpoints cannot bypass it.

Argon2id uses 64 MiB, three iterations and one thread. Valid legacy bcrypt hashes rehash after successful authentication. Password creation accepts 12–1024 bytes; supplied confirmation must match. Unknown identifiers use fixed Argon2 dummy verification. No readable password or frontend persistent credential storage exists.

OTPHP 11.6 verifies 30-second six-digit TOTP with current/adjacent steps. A locked per-user last-step watermark rejects replay. Endroid produces local QR codes. Secrets use libsodium secretbox, random nonces and private base64 32-byte MFA_ENCRYPTION_KEY. Enrollment requires valid TOTP before verification status changes. Ten random 96-bit recovery codes are displayed once and stored as SHA-256 hashes. Consumption is atomic; regeneration invalidates old codes.

Recovery codes satisfy MFA. Recent password-plus-MFA permits self-service authenticator reset, which revokes all sessions/codes and requires enrollment again. Loss of both authenticator and codes fails closed; there is no administrative override. WebAuthn is deferred: deployment RP-ID/origin policy and a tested WebAuthn credential implementation are not configured. No custom passkey implementation was added.

PHP strict sessions retain host-only HttpOnly SameSite=Lax cookies, Secure in production. Production requires HTTPS at PHP. Password login/MFA completion rotate IDs. Registry stores the token digest, separate public revocation reference, identifier/membership/platform context, stage, version, MFA/reauthentication times, browser and expiry. Public record references are not session credentials.

Restricted sessions expire after ten minutes. Active defaults are 30-minute idle/12-hour absolute expiry. Each protected request reloads user/contact/identifier/membership/business/role/version/revocation/expiry. A server-held role snapshot invalidates changed business roles; changed platform scope also invalidates access. Password changes/recovery invalidate all sessions. Logout revokes the current registry row and rotates PHP state.

Sensitive mutations require password-plus-MFA assurance within five minutes. Initial login qualifies; reauthentication refreshes assurance and rotates the cookie. Security settings expose only the user's sessions, recent events and code count.

Mutations require exact APP_URL Origin plus current CSRF. Forwarded IP headers are ignored. Independent endpoint-specific account buckets permit ten attempts per 15 minutes; IP buckets permit 120. Limits expire without permanent lockout. Forms cannot submit before hydration/session initialization.

Recovery resolves an explicit login identifier and targets its verified real contact, including shared-contact cases. Tokens are random, hashed, single-use and expire after 30 minutes. Reset retains MFA and creates no application session. Links use fragments removed after reading. SMTP recovery uses an encrypted outbox to avoid synchronous account-existence timing disclosure. The private worker retries after five minutes, expires jobs after 30 minutes and clears delivered/expired payloads. Local spool is development-only capture.


## Phase 2.1 current authentication policy

See [Phase 2.1 refinement report](phase-02.1-authentication-refinement-report.md) for the implemented session/device policy, endpoints and test evidence. Public navigation observes server authority after hydration; direct Login resumes the existing stage without gratuitous rotation. Observational polling does not renew idle activity. Remember Me changes cookie persistence and registry expiry, never password storage. Normal idle/absolute: 30 minutes/12 hours; remembered subscriber: 7/30 days; remembered administrator: 12 hours/7 days. Trust lasts a fixed 30 subscriber or 7 administrative days; production administrative exemptions default disabled. Credential secrets are HttpOnly and hashed at rest. Password+trusted_device is distinct from fresh MFA; sensitive changes require the existing five-minute fresh-MFA gate. Security Settings separates session revocation from trust revocation. Recovery/security changes invalidate trust through database observation triggers. Mandatory enrollment and first-device MFA remain in force.
