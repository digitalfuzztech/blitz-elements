# Migration And Rollback

Do not migrate blitz_dev_test or production without separate authorization. Phase 1 used only blitz_foundation_test, blitz_foundation_dev and blitz_foundation_legacy. No reset/truncate or existing-record deletion occurred.

001–003 remain unchanged. 004 adds identity/contact/review structures without inferred authority. 005 adds invitation idempotency; 006 adds encrypted SMTP recovery delivery. All are forward-only CREATE/INSERT. Migrator checks checksums, advisory locking, partial migrations and collisions. Its optional file list supports staged legacy testing.

Clean application and legacy upgrade ran on MariaDB 10.4.32. Tests create synthetic users/businesses/product memberships/ownership/admin flags/audits after 001–003, snapshot privately, apply later migrations and compare every preserved row. No new roles, ordinary memberships or login identifiers appear automatically. Contact/review copying and checksum consistency are checked.

Before deployment: tested backup/restoration, inventory/checksum validation, contact/ownership reconciliation and approved privileged provisioning. Ambiguous legacy identities stay unprivileged. No automated legacy authority converter is supplied.

Rollback requires reviewed forward recovery or restoration into a validated environment, not DROP scripts or returning to legacy authentication. MariaDB DDL is not fully transactional; partial migrations require review. Retry logic covers rollback-safe allocations without mail/session side effects.

Tests append unique synthetic fixtures and retain them. No destructive cleanup command exists. Loader validates exact host/port/schema/environment, explicit write approval, isolation marker, spool transport and XAMPP identity. Fixture cleanup is not implicitly exercised.
# Phase 2.1 migration checkpoint

Forward migrations 011/012 were applied to `blitz-new-dev-testing` and `blitz_foundation_phase2_test` only. No reset, reseed or data deletion occurred. Protected owner record snapshots matched after migration and testing. DDL is not transactionally reversible; preserve backups and use a reviewed forward correction for a partial migration. Applied checksums must never be edited to hide a mismatch. Runtime database accounts must not have trigger/schema modification privileges.

To disable future administrative trust exemptions, set `TRUST_ADMIN_ENABLED=0` in private production policy. Policy changes do not retroactively revoke independent active sessions: an authorized containment procedure must separately revoke affected sessions and trust records. Do not remove schema tables or triggers as an emergency bypass. Maintain MFA and CSRF protections throughout a rollback/release decision. No production migration or release is authorized by this checkpoint.

