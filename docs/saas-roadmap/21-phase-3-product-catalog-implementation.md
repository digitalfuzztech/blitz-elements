# Phase 3 product catalog implementation

Date: 2026-12-09. Scope: registered products, lifecycle, plans and feature authorization infrastructure only. No messaging, CRM records, AI providers, queues or workflows. No production connection, deploy, commit, push or merge.

## Starting state

Branch `production-deploy`, HEAD `799d8a868e9f0d4a39dc2d3c8c5b752962099e8c`. Starting `git status --short` and staged diff were empty: earlier Phase 1/2 work had been committed before this task. Preserved that baseline and generated route-tree behavior; no hand edits or history rewriting. Read AGENTS.md and relevant audit/architecture/security/readiness reports. Earlier reports remain historical evidence.

## Canonical products

| Internal ID | Commercial name | Initial lifecycle | Operational / sale |
|---|---|---|---|
| `task-manager` | Task Manager | available | Existing operation and enabled approved plans preserved |
| `whatsapp-ai-chatbot` | WhatsApp Automation | development | Messaging unavailable; new checkout denied |
| `ai-powered-crm` | AI Powered CRM | planned | Registered, not operational or purchasable |
| `all-in-one` | All In One | planned | Registered bundle, not operational or purchasable |

No duplicate WhatsApp ID or renamed foreign key. Old WhatsApp base record/name is preserved; lifecycle metadata supplies the commercial display name. Public marketing slugs remain independent and unchanged. Task Manager is not a bundle component.

`backend/resources/product-catalog.json` is the shared registration contract imported by `src/lib/product-catalog.ts` and read by PHP `ProductCatalog::contract()`. It includes default product presentation/lifecycle, stable feature groups and limit IDs, never customer data. Runtime DB state is authoritative, not JSON defaults. TS ProductId is an explicit union checked against the shared contract; database tests check the seeded contract. Shared-host PHP packaging now includes `resources`.

## Additive migration

`backend/migrations/003_product_features.sql` adds the two product rows and ten normalized extension tables; no ALTER, DROP, reset or modification to 001/002. Ledger checksums for previous files remain valid. Schema total: 33 tables. Migration has 16 statements, applied to the verified isolated `blitz_dev_test` database and rerun safely through the existing ledger. No new commercial prices, plans or quotas are seeded.

| Extension | Responsibility |
|---|---|
| `be_product_lifecycle` | Display name, planned/development/pilot/available/disabled state, operational flag |
| `be_features` | 29 namespaced feature definitions, module ownership, planned/available/disabled implementation |
| `be_product_features` | Intended product capability boundaries, including shared bundle mappings |
| `be_limit_definitions` | Eight configurable limit identifiers |
| `be_plan_feature_sets` | Append-only published plan versions; unique plan/version |
| `be_plan_features` | Exact feature subset for a version; composite primary key |
| `be_plan_limits` | Explicit state/value per version and limit; FK and state/value CHECK |
| `be_plan_settings` | Availability, interval metadata, active version; composite FK prevents wrong-plan active pointer |
| `be_order_feature_sets` | Feature version captured at checkout |
| `be_entitlement_feature_sets` | Version copied to verified paid entitlement |

Existing be_products/be_plans/be_orders/be_entitlements remain their canonical concepts. All new FK deletions default to restrictive behavior. Version/assignment uniqueness, primary keys, supporting indexes and timestamps are verified against MariaDB. Published versions are immutable through the supported CLI/service; privileged direct SQL is not an application API and must not edit historical versions.

## Lifecycle and access

Registration is not sale approval. Purchase requires product enabled + available + operational, an enabled positive-price positive-duration plan, available metadata if present, and a published configured feature set for commercial products. Task Manager legacy plans without metadata retain compatibility. Pilot does not implicitly permit public sale. Disabled products remain visible as disabled in the portal; existing order reconciliation remains possible because a previously initiated provider payment must still be accounted for.

All new operational features are planned and denied. Legacy WhatsApp dashboard still displays unconfigured and its signed webhook still returns unavailable. Existing task/WhatsApp settings and membership route allowlists intentionally remain the legacy workspace boundary. New CRM/bundle setup returns unavailable; no duplicate component business, workspace or subscription is created. Phase 4 must resolve business attachment and membership semantics first.

## Registration-point changes

- Frontend internal catalog/types: shared JSON, canonical IDs, lifecycle/eligibility types. Public `src/data/products.ts`, marketing comparisons and navigation are unchanged.
- `Platform::catalog/portal`: all registered states, only purchasable plans; active/expired subscriptions remain distinct. `Platform::authorize/setup` rejects disabled products and unavailable new workspaces.
- `ProductCatalog`: central known IDs, metadata, backend purchase gating. `Payments` validates before provider initiation and again inside order transaction.
- `Application`: public availability and protected business feature reads. Existing product operational routes remain unchanged, not auto-generated from registration.
- CLI: known IDs shared with catalog, unavailable-product plan creation stays disabled; `catalog:inspect` and `plan:configure` added without a new admin dashboard or customer mutations.
- Portal: retains current layout; identifies unavailable/development/disabled/expired states, only opens a known operational app and only offers backend-approved plans. No fallback from arbitrary product to WhatsApp app.
- Static routing: no new application route needed; existing portal presents truthful unavailable states. Existing shared-host route map and assets remain valid; no production Node server introduced.

## Files changed

New: migration 003; shared JSON; PHP ProductCatalog, FeatureEntitlements, PlanConfiguration and PaymentProvider; database feature regressions; frontend product-catalog tests; temporary-artifact portal browser verifier; reports 21–24.

Modified: `backend/bin/console.php`, `backend/src/Http/Application.php`, services Platform/Payments/Khalti, tests mysql/platform-regressions/schema-regressions/run, `scripts/package-deployment.mjs`, `scripts/test-backend-http.mjs`, `src/lib/product-catalog.ts`, `src/lib/route-access.ts`, `src/components/platform/PortalPage.tsx`, `tsconfig.json`, roadmap 12. Existing environment secrets, SQL 001/002, public marketing/portfolio assets and operational Task Manager UI are unchanged.

Rollback: roll application files back as a reviewed candidate while retaining additive data/tables and original migration history. Do not delete ledger entries or drop tables. Feature activation or price configuration is a separate owner-approved action. Deployment requires its own migration/backup/host review; nothing deployed here.
