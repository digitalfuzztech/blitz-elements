# Database Schema

## Current Phase 2 extension

Persistent manual database: **blitz-new-dev-testing**, utf8mb4_unicode_ci default, 60 tables after migrations 001–010. It was empty on inspection before adoption. It currently has only the two requested administrator identities and no business fixtures. Local contact assurance is explicitly unverified mailbox provisioning. Startup never resets, seeds or silently migrates it.

New isolated administration/regression database: **blitz_foundation_phase2_test**. Previous blitz_dev_test and all three Phase 1 foundation databases were preserved without new migrations or fixtures during Phase 2. The regression loader requires an explicit opt-in to redirect test writes to the new isolated schema; it cannot redirect legacy migration tests into an old database.

| Migration | Added concepts |
| --- | --- |
| 007_local_contact_assurance | Explicit local-operator basis, separate from verified contact timestamps |
| 008_platform_administration | Permission definitions/role maps/overrides, admin audits, notifications, status history, legacy decisions, six-record catalogue metadata, pending owners and invitation delivery linkage |
| 009_admin_self_permissions | Explicit self-account permission for both admin families |
| 010_mail_delivery_attempts | Safe delivery attempt history without message bodies or credentials |

Pending-owner invitations have no membership, namespace, ownership or business until future onboarding. Catalogue metadata references existing product IDs; older product rows are retained. Technical availability is always disabled independently of metadata. Status history and audit/notification writes share mutation transactions. Contact-assurance acceptance is restricted to the exact Windows owner-development boundary and disabled in packaged production code.

008's first local application stopped at a catalogue FK collation mismatch. Only the failed, unapplied statement was corrected to match the original product key collation; the partial ledger was explicitly reviewed/reconciled and resumed. Clean application then passed in the isolated schema. No completed original migration bytes were changed. The owner DB's initially inherited general collation default was explicitly aligned to unicode_ci; existing table records were not rewritten.

## Historical Phase 1 schema

Local schemas: blitz_foundation_test, blitz_foundation_dev, blitz_foundation_legacy. Persistent blitz_dev_test was not migrated/reseeded; no production database accessed. All six migrations produce 48 tables, including preserved legacy tables and the ledger.

| Migration | Changes |
| --- | --- |
| 001–003 | Existing migrations reused unchanged |
| 004_central_identity.sql | Thirteen tables: contacts, platform roles, business identities, memberships, ownership, identifiers, legacy review, MFA, recovery codes, sessions, invitations, resets, security events |
| 005_invitation_idempotency.sql | Transactional invitation request reservations |
| 006_security_outbox.sql | Encrypted SMTP recovery queue |

be_users.id remains identity; its password_hash remains credential storage. Its email column is retained for compatibility; synthetic users receive an opaque compatibility address, never used for delivery. Separate contacts and login identifiers are authoritative.

```mermaid
erDiagram
 be_users ||--|| be_contacts : contact
 be_users ||--o{ be_platform_roles : roles
 be_users ||--o{ be_memberships : membership
 be_businesses ||--o| be_business_identity : identity
 be_business_identity ||--o{ be_memberships : contains
 be_memberships ||--o| be_ownership : protected_owner
 be_users ||--o{ be_login_identifiers : logins
 be_memberships ||--o{ be_login_identifiers : synthetic_binding
 be_users ||--o| be_mfa : encrypted_secret
 be_users ||--o{ be_recovery_codes : hashed_codes
 be_users ||--o{ be_auth_sessions : sessions
 be_users ||--o{ be_identity_invitations : activation
 be_identity_invitations ||--o| be_invitation_requests : idempotency
 be_users ||--o{ be_identity_resets : recovery
 be_users ||--o{ be_security_events : events
```

Case-insensitive uniqueness covers email/synthetic identifiers in one table. Namespaces are globally unique. Composite FKs bind identifiers/sessions to their membership's user. Ownership references membership, business and main_owner role, preventing protected member demotion. CHECK constraints validate roles/statuses. Activation locks token/account so one concurrent acceptance succeeds. Allocation transactions retry only deadlock/lock-timeout errors, at most five times, without mail/session side effects.

004 copies contacts and creates legacy review rows, but creates no login authority, platform roles, namespaces, memberships or ownership from legacy records. Independent reconciliation is required; purchases and legacy admin flags do not imply new authority.
# Phase 2.1 schema addition

Migrations 011 and 012 add `be_trusted_devices` and `be_session_policy` without rewriting existing identities, memberships, credentials or session rows. The current schema ledger has twelve migrations in the authorized owner and Phase 2 isolated databases. Older sessions without a policy row retain the normal expiry policy.

```mermaid
erDiagram
  be_users ||--o{ be_trusted_devices : owns
  be_login_identifiers ||--o{ be_trusted_devices : binds
  be_memberships o|--o{ be_trusted_devices : scopes
  be_auth_sessions ||--o| be_session_policy : configures
  be_trusted_devices o|--o{ be_session_policy : authenticates
```

Device selectors are immutable CHAR(32) keys. Only a SHA-256 secret hash is stored, with context/version snapshots, metadata, fixed expiry and revocation information. Foreign keys protect user, identifier, membership/user and session relationships; indexes support personal device listing and contextual expiry. Session policy stores the Remember Me choice, actual assurance, associated trust and inactivity duration. Row locks serialize credential rotation. Observation triggers revoke trust on security/authority changes, retain revocation audit events and terminate associated sessions for containment. See the Phase 2.1 report for exact defaults and endpoint behavior. These migrations were not applied to production or older development databases.

