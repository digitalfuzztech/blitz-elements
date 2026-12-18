# Phase 2 platform administration

Phase 2 implements the two administrative families and the mandatory Phase 1 correction. Phase 3 has not started. No commit, push, deployment, DNS/hosting change or production database access occurred.

## Implemented

- Shared branded navy/orange shell, collapsible sidebar, mobile drawer, identity/profile menu, notification count, breadcrumbs, responsive tables, filters, pagination, accessible confirmation dialogs, loading/error/empty states.
- Internal overview uses its actual identity, account creation, MFA/contact assurance, own sessions/events. Activities, notifications, profile and security work. CMS/portfolio administration/CRM/inbox/task modules remain unavailable.
- Products overview distinguishes nonplatform identities from memberships, central businesses from legacy review, account statuses, role counts, invitations, legacy review and catalogue count. Launched products is deliberately zero under the release boundary.
- Subscribers, registration details, login identifiers, membership status, business registration/detail and member listing. No passwords/hashes/MFA/session credentials or subscriber operational records returned.
- Permissioned account/business suspension/restoration, fresh-login enforcement, reason/history, transactional audit/notifications and account-wide or membership-scoped session revocation. Platform accounts/self-targeting are protected from ordinary subscriber administration.
- Pending-owner invitations create no business or ownership relationship, accept no business-claim authority, use idempotent request reservation, hashed single-use tokens and encrypted delivery. Resend/revoke invalidates prior tokens and pending queued mail. Activation verifies contact and permits only identity/security context until future onboarding; there is no business scope.
- Exactly six administrative catalogue records with metadata editing; technical availability cannot be enabled. Legacy be_products rows are preserved, including the older bundle identifier.
- Separate security-monitor permission, date/category/result/search filters, real events, audits with actual actor/correlation/outcome, safe legacy decisions without grants, recipient-scoped notifications/read state and own profile changes.
- Branded HTML/plain-text messages, tracked mail attempts, monitored local worker process, SMTP configuration boundary and real-contact verification support. Real SMTP remains blocked pending private credentials and sender confirmation.

## Architecture and migrations

New Administration service and AdministrationApplication dispatcher use CentralAuth context and explicit DB role permissions; no wildcard or email authorization. Overrides cannot cross the role-family boundary. Unimplemented administrative endpoints return unavailable/404. All mutations require CSRF; high-impact actions also require recent password+MFA assurance. Actor/session/account state is reloaded on each HTTP request.

New migrations: 007 local contact assurance; 008 platform permissions/audit/notifications/history/legacy decisions/catalogue/pending owners/delivery linkage; 009 common self-account permissions; 010 mail attempts. Applied only to blitz-new-dev-testing and blitz_foundation_phase2_test. Old Phase 1 databases were not migrated. Tables 001–006 remain unchanged.

Migration 008 initially stopped at a catalogue FK collation mismatch. Completed statements were preserved; the failed, unapplied catalogue statement was corrected to match be_products' unicode collation. The partial ledger was explicitly reconciled and remaining statements resumed after inspecting the failed step. This was a local development recovery, not automatic partial-migration retry or an edit to completed published migrations. Clean 008 application then passed on the isolated Phase 2 database.

## Verification

51 direct MariaDB administration assertions; 68 real administrative browser/security/responsive assertions; eight password-change/recovery browser groups; 12 seeded-owner persistent-browser groups. Phase 1 regressions: 158 authentication assertions, 48 negative/security assertions, six concurrency groups with 16 PHP workers, rerun exclusively against the new isolated schema. PHP unit/security 133, HTTP 19, frontend 13; typecheck/lint, dependency audit, standard/shared builds and portfolio browser regression passed. See testing report for details and any final follow-up results.

Screenshots: private LocalAppData/BlitzElements/foundation/phase2-screenshots. Desktop/mobile captures cover the two dashboards, subscriber listings, catalogue, invitations and audit views. Tested widths: 1920, 1440, 1280, 1024, 768, 430, 390, 360; no document overflow. Table scrolling remains contained.

## Remaining limits

Real Hostinger credentials/account settings and registration sender authorization are unavailable; no real SMTP or mailbox ownership claim. Production requires least-privilege DB credentials, tested restoration, protected independent audit storage, operational supervision/retention, deployment TLS/proxy/CSP review and independent security assessment. Current audit records have no application mutation API but a privileged DB operator can alter storage. Outbox is at-least-once across a crash after SMTP acceptance; stable Message-ID reduces duplicate handling but cannot guarantee exactly-once delivery. An in-flight revoked invitation email may finish sending, but its token is invalid.

Ambiguous suspension history with differing previous statuses in the same timestamp fails closed for review rather than restoring uncertain authority. Legacy decisions cannot confer ownership or admin privileges. Industry dashboards, onboarding, mock payments, subscriptions, investigations and all commercial applications remain unavailable.
