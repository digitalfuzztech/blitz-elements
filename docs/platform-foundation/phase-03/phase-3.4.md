> Historical evidence only. Superseded by the [final Phase 3 report](final-report.md).
> Standalone testing accounts, permissions, credentials and workspaces described below have been removed.
> Historical screenshots of the retired accounts were removed.

# Phase 3.4 — recovery, internal testing and workspaces

Owner confirmed receipt of the ordinary Forgot Password email with the correct
reset link. Missing-email investigation is closed unless a new regression fails.
This confirmation is not acceptance of the new assisted recovery functionality.

Implementation plan:

1. Keep the existing authentication/session engine and six membership/platform
   roles. Represent Product Tester as an internal account classification and
   revocable nonfinancial authorization, not another administrator role.
2. Add an audited recovery request/review/action workflow. Customer recovery
   requires explicit permission, fresh password/MFA, independent identity
   verification and independent review for ownership/takeover risk. Protect
   platform staff and tester identities from ordinary customer controls.
3. Reuse password hashing, encrypted outbox, mandatory MFA and central business
   memberships. Issue restricted, expiring activation grants; they create no
   authenticated session. Customer personally sets the permanent password.
4. Add tester-only workspaces with explicit tenant ownership, dynamic catalogue
   access and no payment records. Existing unfinished execution/provider gates
   remain closed. Use the central industry catalogue for workspace metadata and
   extensible presentation templates, not new product engines.
5. Reuse shared navigation/account components for customer/tester dashboards and
   integrate recovery and testing authorization controls into existing admin UI.
6. Test new migration(s) and every mutable workflow in isolated databases. Keep
   ordinary development at its currently approved schema until explicit approval
   for new primary migration/provisioning. Prepare a restorable private backup
   and a concrete approval handover after isolated verification.

No production operation, commit, push, deployment or Phase 4 is authorized.

## Implementation status and approval boundary

Implemented in source and verified against isolated fixtures. After separate
owner approval and a refreshed, restore-tested backup, migration **017** is now
applied and verified in the persistent primary database. The original account,
security and domain records and encryption key are preserved. Both named tester
accounts are **provisioned, pending personal activation**. Their temporary
credentials are hashed with exactly 24-hour validity; idempotent reprovisioning
and read-only hash verification passed. The plaintext private bootstrap fields
were then cleared. Manual Phase 3.4 acceptance is pending.
New recovery/testing administration is enabled by the completed ledger entry.
Ordinary checkout/authentication retain the consolidated profile and supervised
worker. All six current lifecycle cycles and duplicate-start protection passed.

Read the [recovery and operator runbook](phase34/operations.md),
[migration and preservation plan](phase34/migration-plan.md), and
[verification and manual acceptance guide](phase34/verification.md).

## Account classification and permissions

| Identity | Permitted scope | Explicit exclusions |
| --- | --- | --- |
| Anonymous | Generic, rate-limited assistance request; prove possession of an expiring setup grant | No account-existence disclosure, session, provisioning or workspace authority |
| Main owner / co-owner | Existing active business membership; product/status information; billing view where authorized | No platform administration or other business |
| Manager / staff | Existing selected membership and product membership; profile/security/activity | No customer financial fields or billing navigation, no new team-management UI |
| Product Tester | Active internal authorization, verified MFA, own isolated testing workspaces, available-product licensing | No purchases, customer workspace, customer financial records, administrative role or execution/provider bypass |
| Products Admin | `platform.recovery.manage`; customer recovery verification/execution with fresh password/MFA | No protected staff/tester recovery or tester/customer-workspace crossover |
| Internal Admin | `platform.recovery.review` for independent approval; `platform.testers.manage` for authorization review/suspension/revocation | No automatic Products Admin permissions or customer impersonation |
| Private protected-account operator | Separate explicit maintenance approval, backup, two independent review references and validated platform operator | No public endpoint, password selection, session grant or customer-recovery shortcut |

Product Tester is a classification backed by `be_product_testers`, not a seventh
platform/membership role. Existing six-role session snapshots remain compatible.
Its bootstrap session retains the existing technical fallback; every customer
workspace endpoint independently rejects tester classification. Internal licensing
also verifies central membership, ownership, business status, tester status and
MFA in `internal-testing.ts`. A tester cannot become a paying customer or platform
administrator by submitting a request flag.

## Architecture and route inventory

- `src/backend/phase34.ts`: assistance submission, safe administration projections,
  verification/review/recovery transactions, restricted setup, tester provisioning,
  authorization controls and workspace allocation.
- `src/backend/internal-testing.ts`: dynamic nonfinancial grants, tenant ownership
  checks and optional-schema compatibility. Integrated with `entitlements.ts` and
  `platform.ts`; technical execution remains closed.
- `src/backend/setup-token.ts`: cryptographically random, hashed, identity-selected
  grants bound to the issued contact; no reversible permanent password storage.
- `src/backend/protected-recovery.ts`: private maintenance-only recovery of
  protected platform/tester accounts. Only the private backend CLI imports it;
  it is not an HTTP operation or a shared command-dispatcher operation.
- `POST /api/v1/auth/recovery-assistance`: generic reference, status and timestamp;
  existing CSRF/origin checks and separate IP/identifier throttles apply.
- `POST /api/v1/auth/setup-activate`: consume one expiring contact-bound grant,
  enforce permanent-password composition and invalidate the setup credential.
  Does not create an authenticated session.
- `GET/POST /api/v1/administration/recovery`: explicit recovery/review permission,
  role separation and mandatory fresh password/MFA on every write.
  Server-owned successful TOTP/password reauthentication proof is bound to the
  current administrator session for five minutes; fresh sign-in alone and
  client-supplied assurance fields do not authorize sensitive recovery.
- `GET/POST /api/v1/administration/testers`: Internal Admin-only authorization
  review and status changes; every change revokes prior sessions/devices.
- `GET /api/v1/testing/overview`, `POST /api/v1/testing/workspace`: active tester
  and mandatory MFA; per-tester/per-industry collision-safe allocation and selection.
- `GET /api/v1/workspace/overview`: active customer membership; financial fields
  excluded for manager/staff and product membership enforced for their product cards.
- `POST /api/v1/workspace/profile`: own display name only; no email, role or status
  mass assignment. `GET /api/v1/workspace/notifications`: own notifications only.
- Pages: `/recovery-assistance`, `/account-activation`, `/testing`, `/business`,
  and the existing administrator `?view=recovery` / Internal Admin `?view=testers`.

## Workspace component inventory

`WorkspacePage.tsx` provides the shared responsive shell, collapsible sidebar,
white/full-color official branding, account menu, mobile navigation with inert
hidden content and Escape closure, product cards, real activity, notifications,
profile and security shortcuts. `AuthenticatedAccountMenu.tsx` remains shared with
administration and clearly labels Product Tester classification.

`workspace-templates.ts` resolves the central industry catalogue into fixed
presentation descriptors and section order. It displays genuine identity,
product/subscription and account activity, with empty states. There is no widget
customization engine, booking/CRM/sales metric, invented revenue or operational
industry module. Team management and unfinished reporting are omitted.

`RecoveryManagement.tsx` adds customer context, previously verified contact,
memberships, verification checklist, independent review, explicit confirmation,
justification and history without exposing credential material. `RecoveryPages.tsx`
provides the branded public assistance and restricted permanent-password pages.

The checkout retains a clear non-charging disclosure and consent, while repeated
preview wording was removed from summaries, onboarding and business overview.
No payment state or fulfillment gate was weakened.

## Entitlement and integration safety

Internal testing authorization is a persistent, auditable, revocable record with
no expiry. Available products are queried dynamically; new available products do
not require new paid orders or subscriber entitlements. No payment, revenue or
fake subscription is inserted for a tester. Customer subscriber/business lists
and counts exclude internal testers/workspaces, and ordinary customer-management
writes reject those protected targets.

All existing public product execution routes remain 503; feature evaluation may
recognize an internal grant but still returns `operational=false`. Unreleased
products cannot be executed. No provider credentials, messages, payments, CRM
exports or automation operations were introduced. Future previews/provider tests
require an independently designed, explicitly authorized test adapter and scoped
destinations; this classification does not authorize them.

## Security notes and current limits

Identity verification is an audited human process: the application requires two
approved independent methods, evidence reference, justification and explicit
target confirmation. It cannot itself authenticate legal documents or prove that
a human performed a callback. Operators must follow the runbook. Ownership and
takeover cases force independent Internal Admin review; email possession alone
is insufficient. Verification evidence expires after one day and completed
recovery has a one-hour cooldown. Expired pending recovery can request another
independently reviewed continuation without restoring old credentials.

Local tester contact assurance is explicitly marked `local_operator`, restricted
to the existing exact local boundary. It is not evidence of mailbox receipt.
Production always uses unique emailed activation links; local shared bootstrap
credentials are rejected there. No new live email was sent in this phase; the
owner-confirmed ordinary recovery email is recorded as received, and new workflow
mail was tested through private capture only.

No new dependency or native password binary was introduced. Private definitions,
fixture credentials, MFA keys, SQL backups and email captures remain outside Git.
No original migration file was modified. New SQL is forward-only and was applied
to isolated schemas/restoration clones first, then only 017 to primary following
the owner's explicit approval and verified backup. No production migration ran.
