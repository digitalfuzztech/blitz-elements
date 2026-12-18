# Subscription plans and bundle model

Existing be_plans retains product, name, amount_minor, currency, duration_days and enabled. No existing prices, billing periods, rows or relationships were rewritten. No commercial product plans/prices/quotas are seeded. Disabled synthetic Isolated renewal plans retained by the isolated suite are not production offers.

## Versioned definitions

`PlanConfiguration::publish(planId,data)` is a trusted CLI operation, not a customer endpoint. It validates product feature boundaries, unique known features, interval fields, known limit IDs and explicit state/value semantics. It locks the plan row, creates the next immutable published version, writes exact features/limits, switches active metadata and audits publication. Published rows are not edited by this service; future changes create another version. Failed validation rolls back. Composite FKs prevent attaching an active version belonging to another plan.

Example definition shape (illustrative structure, not approved quotas/prices):

```json
{
  "features": ["whatsapp.access", "whatsapp.shared_inbox"],
  "availability": "draft",
  "intervalUnit": "custom",
  "intervalCount": null,
  "limits": {
    "whatsapp_connections": {"state": "unconfigured", "value": null},
    "ai_tokens": {"state": "disabled", "value": null}
  }
}
```

`intervalUnit` supports day/month/year/custom; non-custom requires a positive integer count, custom requires null. These are configuration metadata. Existing duration_days continues to govern payment expiry arithmetic; calendar billing/proration is not silently introduced by a month/year label. Availability draft/available/disabled gates new sales; unavailable products cannot publish a publicly available plan through the supported service. enabled on the existing plan must also be true. Retiring a plan stops new sales, not an already paid period; explicit entitlement revocation/product disable controls access.

Trusted private-config CLI:

```text
php backend/bin/console.php catalog:inspect
php backend/bin/console.php plan:create PRODUCT NAME AMOUNT_MINOR CURRENCY DURATION_DAYS --allow-write
php backend/bin/console.php plan:configure PLAN_ID definition.json --allow-write
```

Use owner-approved values only. plan:create recognizes all four IDs; unavailable products get enabled=0, so merely registering/creating a plan cannot trigger sale. Existing Task Manager plan creation remains compatible. plan:configure never changes price/currency/duration and defaults to draft. CLI has no new product lifecycle activation command. Existing platform staff authentication and write flags remain; ordinary users cannot configure these tables through HTTP.

## Checkout and activation

Payments validates backend product/plan availability before provider initiation and rechecks within the locked order creation transaction. It snapshots amount/currency/days as before and records the active feature version in be_order_feature_sets. Reconciliation still requires trusted provider lookup and existing reference/amount/currency/status/transaction verification. Paid entitlement receives the order's version in be_entitlement_feature_sets; later plan edits cannot silently expand/shrink an already purchased feature set. Legacy orders/grants without snapshot metadata retain the original task/WhatsApp fallback documented in report 22.

Khalti remains the default provider. Its existing PaymentProvider interface now has its own autoloadable file; optional constructor injection in Payments permits isolated test doubles, never client-supplied success. The same trusted verification path is exercised. Numeric business ID retry comparison was corrected to compare normalized strings/null; otherwise PDO integer versus request string incorrectly rejected a valid existing renewal checkout key. Tests verify one initiation, replayed checkout URL, verified activation, reconciliation replay and checkout-version preservation after a newer plan publication.

Order lock, business/product renewal lock, unique order entitlement and unique provider transaction constraints remain. Independent-process same/distinct renewal and rollback tests continue to pass. Refund terminality is unchanged. No live transaction, provider change, automatic bundle upgrade, credit or proration was introduced.

## Bundle semantics

All In One purchases/grants stay one all-in-one commercial source. Its plan may include the shared WhatsApp/CRM IDs plus integrated IDs within the bundle boundary. No synthetic paid component plans, orders, memberships or businesses are created. Two standalone products may combine their individually licensed features but have no integrated feature mapping. Task Manager remains independent.

Current membership model cannot express a universal business owner or safe bundle-to-component authority. A bundle member can inspect eligible shared capabilities, but cannot operationally exercise them just because of bundle purchase. Bundle operations remain disabled until Phase 4 membership decisions and later actual module implementation. Shared customer/conversation tables are not created in this phase; there is no data-copy path on upgrade.

## Owner decisions and dependencies

Approve prices, seat/number/contact/token/message/storage/workflow limits, overlap policy (sum/max/shared pool/priority), upgrades/downgrades, credits/refunds, grace periods, legacy grandfathering and calendar billing semantics before commercial activation. Phase 4 must add attach-to-existing-business and business-level authority without copying workspaces. Phase 5 meters configured allowances. Later product phases implement the registered features. New APIs remain unavailable until implementation and separate activation approval.
