# Feature entitlement reference

Implemented in `backend/src/Services/FeatureEntitlements.php`. All identifiers are stable registration keys, not proof that features work.

| Group | Feature identifiers |
|---|---|
| Existing Task Manager | `task_manager.access` |
| WhatsApp | `whatsapp.access`, `whatsapp.ai_chatbot`, `whatsapp.shared_inbox`, `whatsapp.human_takeover`, `whatsapp.knowledge_base`, `whatsapp.conversation_history`, `whatsapp.inquiry_capture`, `whatsapp.multilingual`, `whatsapp.analytics` |
| CRM | `crm.access`, `crm.contacts`, `crm.companies`, `crm.leads`, `crm.deals`, `crm.pipelines`, `crm.activities`, `crm.followups`, `crm.customer_history`, `crm.ai_summaries`, `crm.ai_lead_insights`, `crm.analytics`, `crm.import_export` |
| Integration | `integration.access`, `integration.conversation_to_crm`, `integration.unified_inbox`, `integration.customer_journey`, `integration.cross_product_workflows`, `integration.combined_analytics` |

Only task_manager.access is currently implemented/available. All 28 commercial definitions are planned. Product mappings: Task Manager one; WhatsApp nine; CRM thirteen; All In One twenty-eight shared IDs. No copied feature definitions or Task Manager bundle inclusion.

Platform::authorize also requires task_manager.access for Task Manager. Existing legacy grants preserve access, while an explicitly disabled feature or a new plan that excludes it fails closed. Existing project/resource/role checks remain in place; no Task Manager interface or quota policy changed. WhatsApp's legacy foundation remains a separate non-messaging path.

## Resolution algorithm

1. Require active verified customer session through `Identity::user()`, preserving staff-principal separation. Require an active membership joined to a business/product association for the exact requested business; no tenant existence or entitlement data is returned to an outsider.
2. Unknown features return eligible=false, operational=false. Invalid read/write operation is rejected. Globally disabled feature or module product denies eligibility. Product lifecycle and implementation are independent controls.
3. Select active, unexpired same-business source entitlements, enabled/non-disabled source products and active exact source-product memberships for the current user. Neither purchase alone nor arbitrary other-product membership grants a feature.
4. Enforce the product capability boundary and exact published plan version. Snapshot's plan/product must match the original order; a guessed or foreign-plan snapshot cannot grant access. Version feature subset overrides product's intended full capability set.
5. Existing task-manager/whatsapp-ai-chatbot grants lacking version snapshots retain legacy product-level capability semantics. New products never receive this fallback. An order with explicit version metadata but no valid entitlement version cannot fall back to full legacy features.
6. Combine boolean eligibility across valid sources; revoked/expired/disabled/suspended grants are ignored. Eligibility is per-user membership scope as well as per-business license.
7. Operational access additionally requires module operational=true, lifecycle pilot/available, implementation available and existing role authority: owner/manager/member for write, also viewer for read. The owner pointer overrides ordinary role as before. Bundle membership alone never supplies component operational authority in Phase 3; Phase 4 dependency remains fail-closed.
8. `requireFeature(business,feature,operation,optionalLimit)` denies unavailable features and ambiguous/unconfigured/disabled limits. Limits are configuration gates only. No usage counters, reservations, AI billing or quota metering are implemented. Resource-level authorization (for example TaskManager::project) remains required in addition to any general feature permission.

No persistent authorization cache is introduced. Each request observes current session, membership, grant expiry, product and feature configuration. Summary evaluates all registered features; this favors straightforward correctness over a complex caching layer. Optimize batch reads under measured load later while preserving tenant/version keys and revocation behavior.

## Limit semantics

Stable keys: team_members, whatsapp_connections, ai_requests, ai_tokens, messages, crm_contacts, storage_bytes, workflow_executions.

| State | Meaning |
|---|---|
| unconfigured | Missing/unapproved configuration; never inferred unlimited |
| disabled | No capacity for operations requiring this limit |
| limited | Explicit non-negative integer; zero permits no capacity |
| unlimited | Explicit approved unlimited configuration, never a missing/null default |
| conflict | Multiple contributing subscriptions; no commercial aggregation policy approved |

Value is a decimal string or null in API responses to preserve BIGINT precision. Database CHECK requires a value only for limited. One valid source uses that version's limit or unconfigured if absent. More than one contributor returns conflict for every limit, even if values coincide: no summing, maximum selection or invented credit policy. Boolean feature union still works. Runtime operations requiring a limit fail closed until a unique configured policy exists. Actual consumption comparison belongs to Phase 5.

## API contract

- `GET /api/v1/catalog`: public registered products plus approved purchasable plans; no user grants or secrets.
- `GET /api/v1/catalog/{canonical-product-id}`: public runtime availability; unknown product 404.
- `GET /api/v1/businesses/{id}/features`: authenticated membership-scoped feature summary.
- `GET /api/v1/businesses/{id}/features/{namespace.feature}`: same scope, individual read eligibility.

Existing `/portal` remains authenticated and includes current-user product entitlements, memberships and own orders. No price/lifecycle/feature/limit mutation API is exposed. Operational messaging/CRM/AI endpoints do not exist.

Eligibility response fields: feature, businessId, eligible, operational, reason and limits (keyed state/value objects). TS `FeatureEligibility` and limit/lifecycle types live in `src/lib/product-catalog.ts`. Frontend does not grant features locally. Summary is for visibility; future mutations must call requireFeature with the correct write/limit scope and enforce resource ownership themselves.

## Tested boundaries

Database tests cover every registered mapping, bundle-only feature union, standalone separation, subsets, unpublished/foreign snapshots, stale status/expiry, unknown/disabled definitions, revoked membership, outsider/cross-business denial, read versus write viewer authority, conservative limits and legacy task access. PHP HTTP tests reject anonymous feature reads before a DB query; frontend tests validate canonical IDs and registry shape. Full end-to-end authenticated HTTP testing remains a later broader acceptance task, not a claim of the service-level suite.
