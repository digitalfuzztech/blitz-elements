# Safe MySQL schema and migration plan

Executable migrations now exist in `backend/migrations/001_platform.sql` and `002_task_manager.sql`. Preserve checksums and history. No migrations were run during Phase 2 because isolated configuration was unavailable; see [safe local testing](saas-roadmap/17-local-development-and-test-database.md). The historical production database reference is
**`blitz-auth`**. No tables have been inspected remotely, created, reset or dropped;
no credentials or connection are available in this repository. Unknown existing
data must be preserved. See [the PHP plan](php-mysql-backend-plan.md).

## Before initialization

1. Using authorized host tools/phpMyAdmin, inventory server version, database name,
   tables/views/triggers, engines, collations, keys and grants read-only. Capture
   `SHOW CREATE TABLE` definitions for existing tables. Confirm whether the host
   actually runs MySQL or MariaDB and which features it supports.
2. Export a complete database backup and verify restoration into a separate staging
   database. Record maintenance/recovery ownership before any production DDL.
3. Reserve a collision-free `be_` table prefix. If a proposed table already exists,
   compare its actual definition and stop for reconciliation; do not overwrite it,
   silently accept it with `IF NOT EXISTS`, or infer it belongs to this application.
4. Configure separate least-privilege runtime and migration users where possible.
   Runtime normally needs SELECT/INSERT/UPDATE/DELETE on application tables;
   migrations need approved DDL permissions. Never grant browser access. If shared
   hosting prevents separate users, document and limit the available privileges.

Select the existing database through configured PDO `dbname`; do not issue
`CREATE DATABASE`, `DROP DATABASE`, resets or destructive seed scripts. SQL that
names `blitz-auth` must quote the hyphenated identifier correctly. Host/user/password
are independently configured actual values, not derived from the database name.

## Proposed table groups

Physical names below use the provisional `be_` prefix. Implement only the group
approved for its phase; product features and billing are not part of this correction.

| Group                    | Proposed tables and constraints                                                                                                                                                                                                   |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Migration ledger         | `be_schema_migrations`: unique version, checksum, completion timestamp; record reviewed step progress for recovery from partial DDL                                                                                               |
| Central identity         | `be_users`: public opaque identifier, canonical unique email with explicit normalization policy, verification/account status; `be_account_credentials`: one password credential per user, hash sized for algorithm changes        |
| Sessions/tokens          | `be_sessions`: hashed session identifier, user, expiry/revocation, principal context; `be_activation_tokens`, `be_recovery_tokens`: unique token hash, subject, expiry and consumed timestamp; raw tokens are never stored        |
| Catalog                  | `be_products`: unique stable code (`task-manager`, `whatsapp-ai-chatbot`), lifecycle and public metadata; production catalog is legitimate metadata, not purchased customer fixtures                                              |
| Business access          | `be_businesses`; `be_product_memberships`: unique `(user_id, business_id, product_id)`, ordinary role and status; `be_business_products`: unique `(business_id, product_id)`, non-null owner membership reference                 |
| Invitations              | `be_product_invitations`: product/business, inviter, target email, permitted role, hashed expiring token and acceptance/revocation state; invitation acceptance does not grant another product                                    |
| Commerce (later)         | `be_orders`, `be_order_items`, `be_payments`, `be_payment_events`: purchaser/secure guest claim, price snapshots, integer minor-unit amounts and currency, unique provider event/payment identifiers, verified status transitions |
| License (later)          | `be_product_entitlements`, `be_subscriptions`: purchaser/license subject, product, optional business allocation, source order item, validity/status/revocation and unique provider subscription identifier where applicable       |
| Operational security     | `be_platform_administrators`: separately provisioned staff authority; `be_audit_events`, `be_rate_limits`, `be_outbox_jobs`: sanitized audits, throttling and retryable delivery; staff never inferred from customer roles        |
| Task Manager (later)     | Product-scoped projects, tasks, assignments, dependencies, comments and activity; business/product keys on all records and relationships                                                                                          |
| WhatsApp chatbot (later) | Independent product-scoped configuration/integration records; secret material private/encrypted with a separately managed key, never shared through Task Manager roles                                                            |

Use InnoDB foreign keys, compatible `utf8mb4` collation verified on the host,
consistent FK types and indexed tenant/product selectors. Prefer unsigned BIGINT
internal keys plus random public identifiers; public IDs are not authorization.
Use UTC timestamps, explicit nullable fields/status transitions and money as minor
units, never floating point. Choose timestamp precision/index widths only after
checking the actual version. Do not assume MySQL 8-only collations, enforced CHECK
constraints, generated columns or JSON behavior on a possibly older/MariaDB host.
Server validation is required even where database constraints are available.

## Owner and entitlement invariants

Exactly one owner exists for each enabled business/product association, not for a
user across the whole platform. Store ordinary membership roles without an owner
flag; derive ownership solely from `be_business_products.owner_membership_id`.
Use a composite FK to a unique `(id, business_id, product_id)` membership key so
the owner belongs to that exact association. Membership references business and
product independently, avoiding a circular required FK back to business-product.
Insert initial membership then the association in one transaction. Reject removing
or disabling the owner until a valid transfer succeeds. Ownership transfers lock
the association, validate active destination membership and update its one pointer
atomically; log the change in the same transaction. MySQL has no deferred FKs.

Entitlement product/allocation must agree with its order item and business/product
binding; enforce supported composite keys and server transaction checks. Unpaid
orders, email matches, membership alone and a checkout return URL grant nothing.
Team access resolves a licensed business plus active matching membership. A
purchaser's unallocated license permits its product onboarding, not arbitrary
business access. License/payment/member state changes remain separate operations.

Audit/history records and commerce data require intentional retention rules.
Prefer restricted deletion/soft lifecycle transitions for identity, memberships,
payments and ownership; do not blanket-cascade customer deletion into purchase
history. Define child-record deletion policies before implementing each group.

## Repeatable migration procedure

- Add reviewed forward-only, numbered migrations with checksums, explicit target
  schema and preconditions. Never alter an applied migration to change history.
  The future private runner offers `status`, `plan` and `apply`; these commands do
  not exist yet. A plan displays intended statements without executing DDL.
- Apply against a restored staging copy first. Test first application, rerun,
  collision detection, checksum mismatch, partial failure and existing unrelated
  data preservation. Never test this by resetting the production database.
- Before production application, verify backup/restore, target name and inventory,
  obtain review, use a single migration operator/lock and record results. Verify
  availability of an advisory lock such as `GET_LOCK`; if unavailable, use a
  documented maintenance/single-runner procedure, not concurrent executions.
- MySQL DDL often implicitly commits. A transaction around several `CREATE TABLE`
  statements does not guarantee an all-or-nothing migration. Track statement
  progress, validate postconditions and mark completion only after all succeed.
  On failure stop; inspect actual schema and use a reviewed forward repair.
  Do not automatically drop partially created tables or claim transactional DDL
  rollback. See [MySQL implicit commits](https://dev.mysql.com/doc/refman/8.4/en/implicit-commit.html).
- For future changes use additive columns/tables, bounded backfills and a staged
  application transition. Review removals independently with retention/backups;
  frontend rollback must remain compatible with the deployed schema.
- Run the private CLI over SSH if available. Otherwise provide reviewed numbered
  SQL and ledger updates for a controlled phpMyAdmin procedure with equivalent
  pre/post checks. Do not expose a public migration endpoint, installer or web
  database console. Logs record version/result only, never credentials/customer rows.

No synthetic users, purchases or paid entitlements may be inserted by migrations.
Do not retrofit existing unrelated tables into this model without an explicit
mapping and separately reviewed data migration. Final SQL/table definitions and
their host-version compatibility require approval before Phase 2 execution.
