> Configuration instructions below are historical. Use [the current portable development guide](../../local-development.md). Root `.env` and `MAIL_TRANSPORT` supersede private owner profiles and recipient allowlists.

# Final Phase 3 platform foundation

Local completion date: 2026-12-23. Branch: `phase3/mock-purchase-onboarding`.
Final manual email acceptance correction: see the
[purchase diagnosis, resend correction and SMTP evidence](checkout-email-defect.md).
This report supersedes earlier Phase 3 approval checkpoints. No additional Phase 3
refinement phase was created. No production system, Git history, push or merge was touched.

## Final local state

`blitz-new-dev-testing` has migrations 001–019 applied. Original 001–017 checksums
were preserved; 018 retained its rehearsed checksum. Migration 019 removes the
standalone testing tables and obsolete permission through forward statements.
The runner refuses retirement while those tables or obsolete setup grants contain
records. Its statement exceptions are exact reviewed strings, not general DROP or
ALTER permission. Startup and builds never apply migrations.

The two owner-specified obsolete identities were deleted transactionally after
foreign-key inspection and rehearsal on a restored backup. Their current ownership
was verified as three and one exclusive testing businesses. Removal included four
businesses and ownership/membership records, both password credentials, MFA
enrollments, 20 recovery codes, setup grants, contacts, identifiers, sessions,
session authority/policy, trusted devices and exclusive security events. No
commercial orders, payments, entitlements, customer product memberships or product
operational records belonged to the deletion set. No workspace was transferred.

The deletion compared every remaining database row with the pre-deletion snapshot
inside the transaction: records outside the deletion set were identical. The
subsequent migrations change only the reviewed schema and permission definitions.
Two historical provisioning audit events retain their genuine administrator actor,
time and action, with target references and personal summaries redacted. A scan of
every persistent textual database column found neither obsolete email address.
The final database retains four genuine/administrator identity records, with three
active and one pending; no persistent fixture customer was added.

`admin@blitzelement.com`, `products@blitzelement.com` and the genuine subscriber
`aashishrisalrecords@gmail.com` were preserved. Their passwords, MFA and recovery
credentials were not reset. Existing business, purchases, subscriptions and
entitlements remain intact. Ordinary runtime smoke tests create normal anonymous
session/rate records but do not simulate owner login or customer purchases.

## Backup and preservation evidence

Before persistent writes, a private 211,292-byte SQL backup restored successfully
into a new isolated database: 78 tables, 918 rows, 13 triggers and 17 migration
records matched the source. The verification manifest records the dump digest and
preservation checks. Backup directory:

`%LOCALAPPDATA%\BlitzElements\consolidation\backups\primary-20261223T052153296Z-armK7u`

Deletion rehearsal, upgrade through 019, complete schema verification and a safe
second migration application succeeded on that restoration. A separate empty
database also installed all 19 migrations and passed the same checks. Historical
private backups may contain removed accounts and must never be restored into the
active environment automatically. They are outside Git and public assets.

A second backup of the completed state also restored and matched successfully:
207,545 bytes, 82 tables including the ledger, 831 rows, 13 triggers and all 19
migration records. Its directory is
`%LOCALAPPDATA%\BlitzElements\consolidation\backups\primary-20261223T054249696Z-TY6S11`.
Final read-only checks confirmed active permanent-password/MFA records for all
three protected accounts and zero orphans across all 134 foreign-key constraints.
Private evidence is in `consolidation/final-integrity.json`,
`final-cleanup-blitz-new-dev-testing.json` and `final-smtp-verification.json`.

Two initial native regression attempts stopped because the isolated SQL guard did
not yet recognize the reviewed retirement statements, including DROP CONSTRAINT
inside the exact ALTER. Those isolated schemas were retained without ledger edits
or destructive repair. The corrected guard and fresh final regression schema
passed. No such partial migration occurred on the persistent development database.

## Roles and entitlements

Exactly six ordinary roles remain: Internal Administrator, Products Administrator,
Main Business Owner, Co-owner, Manager and Staff. Authentication, mandatory MFA,
trusted devices, recovery codes and sensitive-action reauthentication remain shared.
There is no standalone testing account classification, authentication, provisioning
operator or dashboard. The old `/testing` URL only redirects to Products Admin and
grants no authority. Historical migration 017 remains immutable.

| Entitlement source | Authority and financial meaning                                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Paid commercial    | Verified order/payment and active business/product membership; existing subscription validity rules                                               |
| Complimentary      | Audited Products Admin grant, owned business validation, selected/current/future product scope and optional expiry; no order, payment or revenue  |
| Internal testing   | Active Products Admin, explicit permission and administrator-bound test business; no customer identity, ownership membership, purchase or revenue |

Central `access-grants.ts`, `entitlements.ts` and `Platform.licensedMembership()`
enforce business scope and product availability. Complimentary expiration,
suspension and revocation are checked on the server for every access; grant status
changes invalidate recipient sessions. Current-only grants snapshot product IDs;
future grants and internal testing recognize newly available products. Technical
release restrictions apply to every source, including administrators.

## Products Admin workflows

Product Testing is a dedicated sidebar entry in the normal Products Admin session.
It supports multiple test businesses, centralized industry selection, contact and
address details, country/phone normalization, safe PNG logos, editing, selection,
optimistic revisions, archive and a confirmed reset of only the selected testing
record namespace. Industry templates, product availability and actual audit
activity supply the workspace presentation. No fabricated operational statistics
or unfinished product execution is provided. Administrators cannot select another
administrator's context or a genuine customer tenant by changing an ID.

Customers → Add Customer provisions complimentary access. A fresh password and
authenticator-backed reauthentication are required for creation and status changes.
The form collects holder/email, intended business and industry, country/phone,
product scope, validity and justification. Selected products, all current products
and deliberate current-and-future products are distinct. Existing active customers
require explicit assignment to a genuinely owned active business; credentials and
MFA remain unchanged. Example business names were not seeded.

New complimentary customers reuse the normal encrypted invitation and onboarding:
email verification, expiring temporary password, permanent password, mandatory MFA,
recovery codes, business setup and Main Owner membership. Onboarding has one
exclusive funding reference: a purchase order or a complimentary grant. It is not
a second identity system. Complimentary customers use the same ordinary customer
workspace as paying customers.

## Checkout and delivery

Customer eligibility is independent of SMTP authorization. New valid addresses can
register; approved local recipients may receive SMTP, while other recipients use
private capture. Transport is pinned in the persisted outbox receipt. The worker
and server use the same private profile and database. Production delivery does not
consult development recipient restrictions.

Activated customer purchases require authenticated identity ownership, offer
authorized existing businesses and preserve the permanent password/MFA. Pending
customers reuse their existing restricted setup. Server-owned immutable quotes,
transactional revisions, locking and idempotency protect pricing, payment and
subscription creation. Back navigation retains plan and entered contact/business
state; revised unpaid quotes are superseded and cannot later settle. Completed
orders cannot be edited through history or repeat requests. Development wording
is discreet and truthful; simulated fulfillment is not real financial settlement.
Production mock-payment execution remains closed.

Delivery UI distinguishes queued/retry/failure, private capture and SMTP acceptance.
SMTP acceptance is not inbox receipt. Existing Hostinger settings, sender alias,
reply-to, credentials and supervised worker are preserved. A benign verification
message was accepted by Hostinger for an already authorized recipient. Actual
inbox receipt for that message is unconfirmed. Captures and secrets have no public
inspection endpoint; private operator commands are in the manual guide.

## Security and recovery

Email verification and setup tokens are identity/contact-bound, expiring and
single-use. Permanent passwords use the existing Argon2id implementation. Existing
MFA encryption keys remain unchanged. Session version/authority, idle/absolute
expiry, trusted-device revocation, fresh-factor checks, CSRF, origin validation,
tenant boundaries and administrator role separation remain enforced.

Products Admin assisted customer recovery remains available when both the
authenticator and recovery codes are lost. It requires two independent identity
checks and fresh administrator assurance; owner/high-risk recovery requires an
independent Internal Admin review. Recovery revokes prior credentials and sessions,
issues a one-use password-establishment link, and requires MFA reenrollment.
Platform administrators remain excluded from customer assistance and use the
independently reviewed private protected-recovery process. No tester-specific
recovery or provisioning path remains.

## Automated verification

| Verification                                                                    | Result                                                                                                                                               |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend and backend TypeScript, including final scripts/tests                  | Passed                                                                                                                                               |
| Node unit/security tests                                                        | 49 passed, zero failed                                                                                                                               |
| ESLint                                                                          | Zero errors; seven existing React-refresh warnings                                                                                                   |
| Complete dependency audit, including development dependencies                   | Zero reported vulnerabilities                                                                                                                        |
| Clean installation and restored 017 upgrade through 019; rerun/checksums/schema | Passed; 81 declared application tables, 146 declared indexes, 134 FK relationships, 38 CHECK constraints                                             |
| Native database, identity, mail, concurrency, task-domain and platform suites   | Passed in isolated databases                                                                                                                         |
| Checkout domain regression                                                      | 20 behavioral groups passed                                                                                                                          |
| Products Admin, complimentary and assisted recovery domain regression           | 17 behavioral groups passed                                                                                                                          |
| Paid/development onboarding browser journey                                     | Passed on Node 22: verification, temporary/permanent passwords, MFA, business, logout and login after artifact restart                               |
| Products Admin/complimentary browser journey                                    | Passed on Node 22: back navigation, fresh-factor denial, scoped workspaces, Add Customer, normal onboarding and persistent login                     |
| Authenticated artifact regressions                                              | Passed for both admin families, enrollment, recovery code, trusted-device assurance, role/session authority and real TLS proxy                       |
| Packaged operators from unrelated working directory                             | Passed: migrations, invitation lifecycle and controlled capture delivery                                                                             |
| Production transport artifact checks                                            | Passed: raw socket trust, spoof rejection, certificate-verified TLS proxy; Windows pipe rejected as untrusted                                        |
| Final packaged public routes and accessibility smoke                            | Passed: 40 public routes, 19 application routes, five not-found checks, canonical redirects, PDF, keyboard/focus and eight widths                    |
| Portfolio browser regression                                                    | Passed: eight widths, eight project routes, galleries, animation/reduced motion and image/overflow checks                                            |
| Node 22 production build and native packaging                                   | Passed with Node 22.24.0                                                                                                                             |
| Persistent ordinary runtime                                                     | Passed: 19 migrations, checkout plans, anonymous auth, protected route denials, PDF and supervised worker on the same database                       |
| Windows process lifecycle                                                       | Three Ctrl+C cycles, terminal closure, forced supervisor death and forced npm-owner death passed; every recorded owned PID stopped and 3001 released |
| Duplicate start/listener conflict                                               | Passed; strict 3001 conflict rejection without terminating the existing listener                                                                     |

Browser widths: 360, 390, 430, 768, 1024, 1280, 1440 and 1920. Label-based form
interaction, keyboard country/dial selection, focus, semantic headings, responsive
overflow and reduced motion are exercised. This is not a comprehensive WCAG
conformance certification. Linux-only positive Unix-socket trust was not executed
on this Windows host; Windows rejection and actual TCP/TLS checks were executed.

## Screenshots and handover

- [Desktop checkout](screenshots/02-checkout.png) and [mobile checkout](screenshots/02-checkout-mobile.png).
- [Customer workspace](screenshots/06-business-overview.png).
- [Desktop Product Testing](phase35-screenshots/products-admin-testing-1440.png) and [mobile Product Testing](phase35-screenshots/products-admin-testing-390.png).
- [Desktop Add Customer](phase35-screenshots/add-customer-1440.png) and [mobile Add Customer](phase35-screenshots/add-customer-390.png).
- [Desktop complimentary customer](phase35-screenshots/complimentary-customer-1440.png) and [mobile complimentary customer](phase35-screenshots/complimentary-customer-390.png).

These screenshots use isolated fictional fixtures and contain no temporary
password, MFA secret, recovery link or code. Obsolete account screenshots and
provisioning definitions were removed. Historical documents are labeled superseded;
the final [manual](final-manual.md) and [inventory](phase35/files.md) are authoritative.

Ordinary development remains XAMPP MariaDB → PhpStorm → `npm run dev` →
`http://localhost:3001`. The canonical private owner profile is unchanged except
removal of obsolete recipient authorization. No default runtime profile was added.
Automated profiles are explicitly isolated. All Codex-started application and mail
processes are stopped at handover. MariaDB and unrelated processes remain running.

Owner-only checks remain personal administrator/subscriber credential entry and
actual inbox receipt. Automated tests and historical owner feedback do not claim
manual acceptance of this final implementation.

## Future production requirements

Deployment remains postponed until Phase 4 completion and explicit approval.
Before a future rollout, restore-test a fresh production backup, verify migration
history and engine compatibility, review any legacy records before schema
retirement, supply production-only credentials/origin/proxy trust configuration,
supervise the mail worker, configure production delivery, and verify real-provider
payment settlement separately. Do not copy local root/blank-password settings,
development capture files, isolated fixtures or simulated settlement permission.
No VPS, production DB, Nginx, Cloudflare or deployment automation was modified.

Product execution remains technically closed for unfinished modules. This phase
completes account, commerce/onboarding and authorization foundations; it does not
implement WhatsApp, CRM, Task Manager or other unfinished product modules.
