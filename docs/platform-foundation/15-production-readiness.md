# Production Readiness

## Phase 2 release status

Local administrative implementation and login correction are verified. **No production release is authorized or ready.** Local fixed-password accounts, contact assurance and DB exceptions are development-only; their seeder/runtime helpers are excluded from packaging. No production accounts/database were created or accessed.

Outstanding: private Hostinger credentials and approved sender/alias, actual receipt/verification, supervised mail worker, healthy least-privilege DB provisioning (no XAMPP system-table repair performed), production HTTPS/proxy/CSP review, private storage/keys, backups/restoration, protected independent audits/retention and professional security assessment. Local capture success is not SMTP success. Phase 3 and later subscriber/product workflows remain outside this release.

**NOT READY FOR PRODUCTION RELEASE.** Phase 1 centralized identities, six-role authentication, mandatory MFA, invitation activation, protected ownership, password recovery and revocable sessions are implemented and locally verified. This does not complete the entire platform.

Release requirements: healthy least-privilege DB infrastructure (local mysql.db grant index corruption remains unresolved); verified SMTP and monitored recovery worker; independently approved real administrator provisioning/contact verification; production TLS/proxy/CSP/storage assessment; tested backups/restoration; independent protected audit storage; retention/incident policies; dependency review and independent security assessment. WebAuthn is deferred. No live mail/payment/production database test was performed.

Complete permissions, dashboards, team interfaces, reports, general notifications and investigation/evidence workflows remain later phases. Products and payments stay unavailable. Separate production release approval is mandatory; no automatic deployment.


## Phase 2.1 release blockers and policy

No deployment was performed. Trusted-device administrative exemptions default disabled in production; enabling them requires an approved explicit policy. Session storage must remain private and survive the approved remembered-session duration, with server revocation and protected cleanup. Migration account needs reviewed trigger privileges; application runtime must not have trigger/schema mutation authority. Migrations 011/012 require backup and reviewed forward recovery. SMTP password/authentication, account-specific alias authorization, receipt, From/Reply-To and message authentication headers remain unverified. Local capture/TLS handshake are not delivery proof. Owner-only probing/provisioning commands and local database exceptions are excluded from release artifacts. Tests do not replace an independent security/accessibility assessment, key custody, operational mail/audit retention or a separate release decision. Phase 3 remains unstarted.


## Phase 2.2 configuration safeguards

Private dotenv is explicitly selected outside public/Git/deployment directories and parsed by maintained phpdotenv 5.8.1. Unknown fields, invalid SMTP TLS pairing, unsafe production settings and owner/test cross-selection fail closed. Production artifacts define a production-only marker and reject a development/test APP_ENV in addition to hard-disabling local database exceptions. Required production database, encryption-key and approved SMTP settings must be configured privately; debug output, two-factor requirements, Secure production cookies and TLS verification cannot be disabled through invented dotenv flags. See the environment guide for complete supported settings. Packaging rejects environment/private configuration files and client secret markers. No release/deployment or hosting/DNS change occurred.

Actual SMTP alias receipt remains unverified because the private password is absent. The observed browser-check screen could not be reproduced or conclusively attributed; no external protection was disabled. These limitations and the need for independent professional/security/accessibility review remain. Phase 3 is not authorized by this checkpoint.
