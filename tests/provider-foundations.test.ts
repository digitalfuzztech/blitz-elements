import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  verifyWhatsAppSignature,
  whatsAppWebhook,
  khalti,
} from "../src/backend/integrations.ts";
import { verifiedPayment } from "../src/backend/payments.ts";
test("provider foundation validates signed payloads but never enables messaging", async () => {
  const signature =
    "sha256=" + createHmac("sha256", "fixture").update("payload").digest("hex");
  assert.ok(verifyWhatsAppSignature("payload", signature, "fixture"));
  assert.equal(verifyWhatsAppSignature("changed", signature, "fixture"), false);
  assert.equal(verifyWhatsAppSignature("payload", signature, ""), false);
  assert.throws(
    () => whatsAppWebhook("payload", signature, "fixture"),
    /not enabled/,
  );
  await assert.rejects(khalti({}).lookup("fixture"), /not configured/);
});
test("payment provider verification rejects mismatched amount, currency and reference", () => {
  const result = {
    pidx: "ref",
    status: "Completed",
    total_amount: 100,
    transaction_id: "fixture",
  };
  const order = { amount_minor: "100", currency: "NPR" };
  assert.ok(verifiedPayment(result, order, "ref"));
  for (const override of [
    { status: "Pending" },
    { pidx: "other" },
    { total_amount: 101 },
    { transaction_id: "" },
  ])
    assert.equal(
      verifiedPayment({ ...result, ...override }, order, "ref"),
      false,
    );
  assert.equal(
    verifiedPayment(result, { ...order, currency: "USD" }, "ref"),
    false,
  );
});
