# Final Phase 3 implementation inventory

This is the complete current working-tree source/operator/test inventory relative
to the branch baseline, including earlier Phase 3 implementation. Private profiles,
SQL backups, captures and credentials are outside Git.

- Schema: immutable history 001?018 plus forward retirement 019.
- Authority: centralized paid, complimentary and administrator-bound testing checks.
- Recovery: shared assisted customer and protected platform recovery retained.
- UI: purchase wizard, ordinary customer workspace, Products Admin testing/Add Customer.
- Runtime: one native server and supervised worker with the canonical private profile.
- Verification: database/domain/artifact/browser, security, lifecycle and public route suites.

Removed standalone provisioning, authorization, identity guards, management UI and
tester-specific tests are absent from the inventory. `phase34.ts` now supplies
shared assisted recovery only; `/testing` is a non-authorizing compatibility redirect.

## Source, configuration and verification files

- `.env.example`
- `backend/migrations/015_mock_purchase_onboarding.sql`
- `backend/migrations/016_onboarding_delivery.sql`
- `backend/migrations/017_assisted_recovery_and_product_testing.sql`
- `backend/migrations/018_admin_testing_and_complimentary_access.sql`
- `backend/migrations/019_remove_standalone_testing.sql`
- `package-lock.json`
- `package.json`
- `scripts/assert-artifact-port.ts`
- `scripts/audit-development-consolidation.ts`
- `scripts/audit-phase31.ts`
- `scripts/authorize-development-recipient.ts`
- `scripts/backend.ts`
- `scripts/backup-development-preservation.ts`
- `scripts/configure-consolidated-development.ts`
- `scripts/consolidate-development.ts`
- `scripts/dev-server.mjs`
- `scripts/exclude-imported-qa-mail-history.ts`
- `scripts/inspect-mail-capture.ts`
- `scripts/inspect-native-process.ps1`
- `scripts/migration-test-config.ts`
- `scripts/native-dev-preflight.ts`
- `scripts/native-environment.mjs`
- `scripts/phase3-mail-worker.ts`
- `scripts/phase3.ts`
- `scripts/phase31-existing-account-mail.ts`
- `scripts/phase31-live-smtp.ts`
- `scripts/prepare-artifact-test-profile.ts`
- `scripts/prepare-phase3-regression.ts`
- `scripts/prepare-phase35-native-profile.ts`
- `scripts/rehearse-development-migrations.ts`
- `scripts/reproduce-development-checkout.ts`
- `scripts/resend-checkout-mail.ts`
- `scripts/smoke-routes.mjs`
- `scripts/test-auth-artifact.ts`
- `scripts/test-database-foundation.ts`
- `scripts/test-final-public.mjs`
- `scripts/test-native-lifecycle.mjs`
- `scripts/test-native-windows-lifecycle.py`
- `scripts/test-native-worker-probe.ts`
- `scripts/test-packaged-operators.ts`
- `scripts/test-phase3-browser.ts`
- `scripts/test-phase3-domain.ts`
- `scripts/test-phase31-delivery.ts`
- `scripts/test-phase35-browser.ts`
- `scripts/test-phase35.ts`
- `scripts/test-proxy-artifact.ts`
- `scripts/test-session-authority.ts`
- `scripts/verify-consolidated-runtime.ts`
- `scripts/verify-development-preservation.ts`
- `scripts/verify-native-schema.ts`
- `src/backend/access-grants.ts`
- `src/backend/admin-reads.ts`
- `src/backend/admin-writes.ts`
- `src/backend/api.server.ts`
- `src/backend/checkout-provider.ts`
- `src/backend/config.ts`
- `src/backend/database.ts`
- `src/backend/development-policy.ts`
- `src/backend/entitlements.ts`
- `src/backend/http.ts`
- `src/backend/mail.ts`
- `src/backend/migrations.ts`
- `src/backend/payments.ts`
- `src/backend/phase3-mail-policy.ts`
- `src/backend/phase34.ts`
- `src/backend/phase35.ts`
- `src/backend/platform.ts`
- `src/backend/protected-recovery.ts`
- `src/backend/purchase-onboarding.ts`
- `src/backend/setup-token.ts`
- `src/components/platform/AdministrationPage.tsx`
- `src/components/platform/AuthPages.tsx`
- `src/components/platform/CommercialAdministration.tsx`
- `src/components/platform/InternationalFields.tsx`
- `src/components/platform/PurchasePages.tsx`
- `src/components/platform/RecoveryManagement.tsx`
- `src/components/platform/RecoveryPages.tsx`
- `src/components/platform/WorkspacePage.tsx`
- `src/components/products/PurchaseAction.tsx`
- `src/lib/business-industries.ts`
- `src/lib/central-auth.ts`
- `src/lib/international-phone.ts`
- `src/lib/public-session.ts`
- `src/lib/workspace-templates.ts`
- `src/routeTree.gen.ts`
- `src/routes/_auth.account-activation.tsx`
- `src/routes/_auth.onboarding.tsx`
- `src/routes/_auth.purchase.continue.tsx`
- `src/routes/_auth.purchase.verify.tsx`
- `src/routes/_auth.recovery-assistance.tsx`
- `src/routes/_auth.request-password.tsx`
- `src/routes/_public.index.tsx`
- `src/routes/_public.products.$slug.tsx`
- `src/routes/_public.products.index.tsx`
- `src/routes/_public.purchase.index.tsx`
- `src/routes/admin.index.tsx`
- `src/routes/business.tsx`
- `src/routes/testing.tsx`
- `src/server.ts`
- `tests/backend-foundation.test.ts`
- `tests/backend-operator.test.ts`
- `tests/development-consolidation.test.ts`
- `tests/phase3-security.test.ts`
- `tests/phase31-security.test.ts`
- `tests/phase34-policy.test.ts`
- `tests/phase35-policy.test.ts`
- `tsconfig.backend.json`

## Documentation and screenshots

The [final report](../final-report.md), [manual](../final-manual.md) and
[verification](verification.md) supersede historical checkpoints. Current sanitized
screenshots are in `../screenshots/` and `../phase35-screenshots/`. Old tester
screenshots and account-specific provisioning files were removed.
