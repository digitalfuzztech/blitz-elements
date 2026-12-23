import type {
  PoolConnection,
  RowDataPacket,
  ResultSetHeader,
} from "mysql2/promise";
import { rows, transaction } from "./admin-common.ts";
import { ApiError } from "./http.ts";
import { text } from "./admin-common.ts";
import { purchasablePlan } from "./products.ts";
import type { DomainIdentity } from "./domain-policy.ts";
import { khalti } from "./integrations.ts";
export interface PaymentProvider {
  initiate(
    order: Record<string, unknown>,
  ): Promise<{ reference: string; url: string }>;
  lookup(reference: string): Promise<Record<string, unknown>>;
}
export class Payments {
  private c: PoolConnection;
  private identity: DomainIdentity;
  private provider: PaymentProvider;
  constructor(
    c: PoolConnection,
    identity: DomainIdentity,
    provider: PaymentProvider = khalti(),
  ) {
    this.c = c;
    this.identity = identity;
    this.provider = provider;
  }
  async create(data: Record<string, unknown>) {
    await this.identity.user();
    const plan = text(data, "planId", 20);
    text(data, "requestKey", 80);
    text(data, "businessId", 20, false);
    await this.identity.throttle("checkout");
    return purchasablePlan(plan);
  }
  async reconcile(id: string) {
    const user = await this.identity.user(),
      order = (
        await rows(
          this.c,
          "SELECT o.*,p.provider_reference FROM be_orders o JOIN be_payments p ON p.order_id=o.id WHERE o.id=? AND o.user_id=?",
          [id, user["id"]],
        )
      )[0];
    if (!order || !order["provider_reference"])
      throw new ApiError(
        404,
        "not_found",
        "Order or provider reference not found.",
      );
    await this.identity.throttle("payment-lookup");
    return applyPayment(
      this.c,
      order,
      await this.provider.lookup(String(order["provider_reference"])),
    );
  }
  apply(order: RowDataPacket, result: Record<string, unknown>) {
    return applyPayment(this.c, order, result);
  }
}
export function verifiedPayment(
  result: Record<string, unknown>,
  order: Record<string, unknown>,
  reference: string,
) {
  return (
    result["pidx"] === reference &&
    result["status"] === "Completed" &&
    String(result["total_amount"] ?? "") === String(order["amount_minor"]) &&
    order["currency"] === "NPR" &&
    typeof result["transaction_id"] === "string" &&
    result["transaction_id"] !== ""
  );
}
// Internal reconciliation domain only. HTTP checkout/provider routes remain blocked.
export async function applyPayment(
  c: PoolConnection,
  order: RowDataPacket,
  result: Record<string, unknown>,
) {
  return transaction(c, () => applyPaymentInTransaction(c, order, result));
}
// Caller must own a transaction; shared by verified-provider reconciliation and
// the explicitly isolated development gateway. Never an HTTP provider bypass.
export async function applyPaymentInTransaction(
  c: PoolConnection,
  order: RowDataPacket,
  result: Record<string, unknown>,
) {
  const locked = (
    await rows(c, "SELECT * FROM be_orders WHERE id=? FOR UPDATE", [
      order["id"],
    ])
  )[0];
  if (!locked) throw new ApiError(404, "not_found", "Order unavailable.");
  if (verifiedPayment(result, locked, String(order["provider_reference"]))) {
    if (!["pending", "paid"].includes(String(locked["status"])))
      throw new ApiError(
        409,
        "payment_state_conflict",
        "This payment requires review.",
      );
    if (locked["status"] !== "paid") {
      await c.execute("UPDATE be_orders SET status='paid' WHERE id=?", [
        order["id"],
      ]);
      await c.execute(
        "UPDATE be_payments SET status='completed',transaction_reference=?,updated_at=UTC_TIMESTAMP() WHERE order_id=?",
        [result["transaction_id"], order["id"]],
      );
      let from = Math.floor(Date.now() / 1000);
      if (locked["business_id"]) {
        await rows(
          c,
          "SELECT business_id FROM be_business_products WHERE business_id=? AND product_code=? FOR UPDATE",
          [locked["business_id"], locked["product_code"]],
        );
        const current = (
          await rows(
            c,
            "SELECT expires_at FROM be_entitlements WHERE business_id=? AND product_code=? AND status='active' ORDER BY expires_at DESC LIMIT 1 FOR UPDATE",
            [locked["business_id"], locked["product_code"]],
          )
        )[0];
        if (current)
          from = Math.max(
            from,
            Date.parse(String(current["expires_at"]) + "Z") / 1000,
          );
      }
      const [grant] = await c.execute<ResultSetHeader>(
        "INSERT INTO be_entitlements(user_id,product_code,business_id,order_id,expires_at) VALUES (?,?,?,?,?)",
        [
          locked["user_id"],
          locked["product_code"],
          locked["business_id"],
          locked["id"],
          new Date((from + 86400 * Number(locked["duration_days"])) * 1000)
            .toISOString()
            .slice(0, 19)
            .replace("T", " "),
        ],
      );
      const snapshot = (
        await rows(
          c,
          "SELECT s.feature_set_id FROM be_order_feature_sets s JOIN be_plan_feature_sets fs ON fs.id=s.feature_set_id WHERE s.order_id=? AND fs.plan_id=? AND fs.status='published'",
          [locked["id"], locked["plan_id"]],
        )
      )[0];
      if (snapshot)
        await c.execute(
          "INSERT INTO be_entitlement_feature_sets(entitlement_id,feature_set_id) VALUES (?,?)",
          [grant.insertId, snapshot["feature_set_id"]],
        );
      await c.execute(
        "INSERT INTO be_audit_events(event,actor_id,product_code,resource_id) VALUES ('payment_verified',?,?,?)",
        [locked["user_id"], locked["product_code"], locked["id"]],
      );
    }
    await c.execute(
      "UPDATE be_payments SET updated_at=UTC_TIMESTAMP() WHERE order_id=?",
      [locked["id"]],
    );
    return { status: "paid" };
  }
  if (result["pidx"] !== order["provider_reference"])
    throw new ApiError(502, "payment_mismatch", "Provider reference mismatch.");
  const status = String(result["status"] ?? "");
  if (
    ["Refunded", "Partially refunded", "User canceled", "Expired"].includes(
      status,
    )
  ) {
    const next = ["Refunded", "Partially refunded"].includes(status)
      ? "refunded"
      : "canceled";
    await c.execute("UPDATE be_orders SET status=? WHERE id=?", [
      next,
      locked["id"],
    ]);
    await c.execute(
      "UPDATE be_entitlements SET status='revoked' WHERE order_id=?",
      [locked["id"]],
    );
    await c.execute(
      "UPDATE be_payments SET status=?,updated_at=UTC_TIMESTAMP() WHERE order_id=?",
      [next, locked["id"]],
    );
    return { status: next };
  }
  if (status === "Completed")
    throw new ApiError(
      409,
      "payment_mismatch",
      "Payment amount or currency does not match.",
    );
  await c.execute(
    "UPDATE be_payments SET updated_at=UTC_TIMESTAMP() WHERE order_id=?",
    [locked["id"]],
  );
  return { status: "pending" };
}
