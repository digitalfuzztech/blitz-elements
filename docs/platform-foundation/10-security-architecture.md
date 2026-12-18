# Security Architecture

## Phase 2 changes

Development cookie names include APP_URL+DB_NAME to prevent cross-port session-directory collisions. Production cookie security is unchanged. Loopback alias requests are redirected to the canonical localhost frontend origin; CSRF remains strict. See phase-01-login-correction-report.md for reproduction.

Local operator contact assurance is a separate, exact-owner-database-only development state, not verified mailbox ownership. Production ignores it; packaged local exception methods return false. Owner seeder accepts credentials through private STDIN, requires explicit invocation, validates exact local DB and never updates existing credentials/MFA/settings. It is excluded from production packaging. Fixed initial credentials were removed from test source and are private local data only.

Administration requires fresh centralized context, exact platform family, explicit DB permission and validated target. Protected subscriber target checks exclude all platform-role identities/self. Sensitive changes require recent MFA-backed authentication and reason. Mutations, audit/history and notifications are transactional. Restoration does not revive revoked sessions or activate pending identities. Ambiguous previous status fails closed for review.

Registration-level subscriber access is separate from confidential operational evidence. No impersonation, operational exports, investigation or evidence API exists. Catalogue metadata cannot override the HTTP release boundary. Pending owner activation has no business scope.

Application audit access is permissioned with no modification/deletion API. Bootstrap host-operator checks are additionally appended to a protected private provisioning log with actual OS operator identity. Ordinary HTTP operations retain the authenticated administrator's user/role/correlation. A privileged host/DB operator can still tamper; independent protected production audit storage remains required.

SMTP requires approved private sender configuration and encrypted queuing. Attempts are recorded without credential/body dumps. At-least-once delivery and in-flight invalidated-token messages are documented limitations. Real SMTP/sender authorization are not verified. No system privilege table repair was attempted; root exception remains local-only and least-privilege production infrastructure remains mandatory.

The HTTP dispatcher is a central allowlist. Protected requests revalidate user, business, membership, identifier, role and MFA assurance. Restricted sessions have no ordinary account access. Legacy authority stays unavailable pending review. All product/payment/onboarding containment remains enforced.

Dependencies: OTPHP 11.6, Endroid QR Code 6.0.9, libsodium and PHPMailer 7.5.0. Endroid is constrained to the PHP 8.2-compatible 6.0 patch line; its 6.1 line requires PHP 8.4. Local execution used PHP 8.4.23. PHPMailer upgraded because the prior 6.x constraint could not resolve without advisories. Composer audit reports no advisories. References: [OTPHP](https://docs.spomky-labs.com/otphp/) and [Endroid](https://github.com/endroid/qr-code).

MFA_ENCRYPTION_KEY is a private base64 32-byte random key, independent per environment. Back up encrypted MFA/outbox data and key separately with restricted operators. Key loss prevents verification; never bypass it. Production rotation needs reviewed offline decrypt/re-encrypt, integrity verification and rollback backup, not simple key replacement. No secrets are in reports/frontend variables.

SMTP recovery queues encrypted payloads instead of waiting for delivery on public requests. Run recovery-worker.php at least once per minute; monitor retries/expiry. Local spool is rejected in production. Security notifications use verified real contacts.

API JSON is no-store/nosniff/no-referrer/frame-denied. Private SSR pages use no-store/no-referrer/frame denial; static shells get equivalent Apache headers with mod_headers. No private data is prerendered. Full production CSP, HSTS and HTTPS/proxy behavior need deployment assessment. Forwarded IP headers are ignored.

The local root exception requires Windows CLI/CLI-server, loopback, verified XAMPP version/account/paths, explicit process/private opt-ins, approved dev/test environment and three exact schemas. Production rejects it. A query boundary rejects system/global/destructive statements. Packaging stubs both local exceptions to false and excludes local bootstrap/health commands.

XAMPP mysql.db index corruption prevented GRANT. No system-table repair occurred. The failed least-privilege bootstrap left an unused local account and initially empty test schema; no privileged production access was created. Proper least-privilege credentials remain a release requirement.

Security events have immutable application IDs/timestamps and no mutation API; a privileged DB operator can still alter storage. Independent protected audit storage, retention, real SMTP verification, breach-password screening, backup restoration and professional review remain release requirements. No investigation, impersonation or credential-viewing API exists.


## Phase 2.1 trust boundaries

The server validates immutable identity, identifier, membership, role snapshot and credential version for device trust. Random 256-bit device secrets are stored only as SHA-256 hashes; selector cookies are HttpOnly/Lax, Secure in production, with application/context-specific development names. Row locks serialize consumption and secret rotation without extending the original expiry. Browser/IP/OS metadata are never credentials. Trusted-device assurance has no fresh MFA timestamp. Observation-only session checks do not refresh inactivity timestamps. New trust and revocation events are recorded without secrets; relevant security changes revoke associated sessions. Device management is owner-scoped and requires recent MFA. Prerendered public HTML contains no identity/context or administrative destination. Cross-tab messages carry only an invalidation signal. Local cookie naming prevents accidental collisions; browsers do not isolate cookies by port. See the Phase 2.1 report for limitations and tests. SMTP peer/name verification is explicit, with no sender fallback or credential logging.
