# Product and entitlement strategy

## Stable identifiers

| Marketing slug | Internal product code | Policy |
|---|---|---|
| Existing Task Manager app | `task-manager` | Preserve IDs, routes, purchases and records |
| `whatsapp-automation` | `whatsapp-ai-chatbot` | Keep legacy code and relationships; marketing alias only |
| `ai-powered-crm` | proposed `ai-powered-crm` | Add disabled until acceptance |
| `all-in-one` | proposed `all-in-one` | Commercial bundle; invokes shared modules |

Audit touchpoints: `src/data/products.ts`, `src/lib/{product-catalog,route-access,routes}.ts`, `backend/migrations/001_platform.sql`, `Platform::{catalog,setup,authorize,access}`, `Payments::{create,apply}`, `Application::route`, `backend/bin/console.php` plan:create. Additive future work must update every allowlist and tests together. No IDs or migrations changed in this phase.

## Entitlement resolution

Keep `be_entitlements` as commercial source grants with order provenance and expiry. Add feature definitions, versioned product/plan feature mappings and source-linked business feature grants, or resolve those mappings dynamically with a short-lived versioned cache. Prefer dynamic resolution initially to avoid stale materializations. Cache keys include business and grant version; expiry is always checked server-side. Refund removes only the originating source. Overlapping purchases yield feature union and approved quota rules, never accidentally duplicate usage allowance.

| Grant | Proposed features |
|---|---|
| Task Manager | `tasks.projects`, `tasks.manage`, existing role restrictions |
| WhatsApp | `wa.connect`, `wa.inbox`, `wa.send`, `wa.ai`, `knowledge.read` |
| CRM | `crm.contacts`, `crm.pipeline`, `crm.activities`, `crm.ai` |
| All In One | WhatsApp + CRM + `integration.conversation_crm`, `workflow.advanced`, `analytics.unified` |

Features grant availability, never a role. All In One must provision or explicitly map component product memberships; a bundle membership alone must not create arbitrary component ownership. Require workspace owner consent and explicit module role selection, audited atomically. Keep Task Manager independent unless commercially included later by approval.

Add attach-product-to-existing-business operation: require workspace administrator/owner authority, lock unused matching grant, create association and scoped owner membership if needed, allocate grant atomically. Existing setup remains compatible. Existing purchase renewal checks require an existing product owner, so initial attach must be a separate authorized flow, not a weakened renewal rule.

Independent subscriptions remain independent after upgrades; do not rewrite old orders. Decide whether upgrade uses a new bundle purchase with retained standalone expiry or approved crediting. Proration, tax, seats, quota addition versus maximum, grandfathered plan versions, grace periods, downgrade/export access and refund allocation require owner decisions. Defer new payment functionality.

Acceptance tests: active/expired/revoked/disabled grants; overlapping bundle and standalone; refund replay; unknown features deny; component viewer cannot send/edit; Task Manager remains accessible unchanged; attach transaction replay does not duplicate membership; all API/CLI/catalog types agree.
