# Phase 1 authentication implementation report

Phase 1 delivers centralized identity, mandatory MFA and minimal role verification interfaces. It does not complete or approve the whole platform, Phase 2, products or a production release.

Implemented: explicit platform/business roles; protected ownership; globally unique email/synthetic login reservations; concurrency-safe namespace/member allocation; controlled invitation provisioning, idempotency, resend/revocation and transactional activation; Argon2id with legacy verification; mandatory TOTP/QR enrollment; replay protection; hashed single-use recovery codes; secure self-service MFA reset; account-targeted password recovery; encrypted SMTP recovery outbox; revocable DB session registry; recent assurance; personal security/session/history screens; six isolated role verification pages; centralized redacted security events.

Reused PHP/PDO, be_users credential storage, session/CSRF mechanisms, private mail adapter, existing branding/layout and TanStack routing. No product authentication framework or separate user database introduced.

New backend code: CentralApplication, CentralAuth, Identifiers, IdentityProvisioning, RecoveryDelivery, SecretVault; migrations 004–006; controlled foundation-local/provision/health and recovery-worker CLI commands; foundation isolation/authentication/negative/migration/concurrency/browser-fixture/worker tests. Existing Config, Database, Migrator, Identity throttle, Application and Composer dependencies updated. New frontend central-auth client, authentication/security components and activate/MFA/security/role routes. Shared-hosting route/header and production packaging policies updated. Start/stop scripts added; existing user changes retained on foundation/security-audit.

Only blitz_foundation_test, blitz_foundation_dev and blitz_foundation_legacy received migrations/fixtures. Existing blitz_dev_test and production were not migrated/reseeded. Migration 001–003 checksums retained. Legacy authority is placed in review, never automatically promoted.

Verification details and commands are in 13-testing-report.md. Screenshots and temporary browser credentials remain outside Git, with sensitive fields masked in screenshots. Manual activation instructions are in 14-local-development-guide.md; users choose their own credentials and authenticator.

Local frontend http://localhost:3001; login http://localhost:3001/login; PHP diagnostic http://127.0.0.1:8083/api/v1/auth/session. No push, deployment, production configuration change or production administrative account activation occurred.

Release blockers: repair/provision healthy least-privilege database infrastructure through an approved procedure (no mysql.db repair attempted here); verified SMTP plus monitored recovery cron; approved real administrator ownership/provisioning; production TLS/proxy/storage/CSP review; tested backups/restoration; independently protected audit destination; retention/incident policies and independent security assessment. WebAuthn is explicitly deferred. Ambiguous legacy/multi-owner email contexts deny until reviewed selection is implemented. Loss of all MFA factors does not enable an administrative bypass.

Do not begin Phase 2 or commercial products without separate instruction and review. Local Phase 1 acceptance is distinct from production readiness.
