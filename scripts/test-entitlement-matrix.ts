import assert from "node:assert/strict";
import type {
  PoolConnection,
  RowDataPacket,
  ResultSetHeader,
} from "mysql2/promise";
import {
  evaluateFeature,
  requireFeature,
} from "../src/backend/entitlements.ts";
import { productContract } from "../src/backend/products.ts";
import { randomHex } from "../src/backend/crypto.ts";

export async function entitlementMatrix(
  c: PoolConnection,
  user: string,
  business: string,
) {
  const insert = async (sql: string, values: (string | number | null)[]) => {
    const [result] = await c.execute<ResultSetHeader>(sql, values);
    return String(result.insertId);
  };
  const grant = async (product: string, features: string[]) => {
    const membership = await insert(
      "INSERT INTO be_product_memberships(user_id,business_id,product_code,role) VALUES (?,?,?,'member')",
      [user, business, product],
    );
    await c.execute(
      "INSERT INTO be_business_products(business_id,product_code,owner_membership_id) VALUES (?,?,?)",
      [business, product, membership],
    );
    const plan = await insert(
      "INSERT INTO be_plans(product_code,name,amount_minor,currency,duration_days) VALUES (?,'Snapshot matrix',100,'NPR',30)",
      [product],
    );
    const set = await insert(
      "INSERT INTO be_plan_feature_sets(plan_id,version_number,status) VALUES (?,1,'published')",
      [plan],
    );
    for (const feature of features)
      await c.execute(
        "INSERT INTO be_plan_features(feature_set_id,feature_code) VALUES (?,?)",
        [set, feature],
      );
    const order = await insert(
      "INSERT INTO be_orders(user_id,plan_id,product_code,business_id,amount_minor,currency,duration_days,request_key,status) VALUES (?,?,?,?,100,'NPR',30,?,'paid')",
      [user, plan, product, business, randomHex()],
    );
    await c.execute(
      "INSERT INTO be_order_feature_sets(order_id,feature_set_id) VALUES (?,?)",
      [order, set],
    );
    const entitlement = await insert(
      "INSERT INTO be_entitlements(user_id,product_code,business_id,order_id,expires_at) VALUES (?,?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY))",
      [user, product, business, order],
    );
    await c.execute(
      "INSERT INTO be_entitlement_feature_sets(entitlement_id,feature_set_id) VALUES (?,?)",
      [entitlement, set],
    );
    return { plan, set, entitlement, membership };
  };
  const evaluate = (feature: string, operation = "read") =>
    evaluateFeature(c, user, business, feature, operation);
  await c.beginTransaction();
  try {
    const wa = await grant(
      "whatsapp-ai-chatbot",
      productContract.features["whatsapp-ai-chatbot"],
    );
    for (const code of productContract.features["whatsapp-ai-chatbot"]) {
      const result = await evaluate(code);
      assert.ok(result.eligible, code);
      assert.equal(result.operational, false, code);
    }
    assert.equal((await evaluate("crm.contacts")).eligible, false);
    await c.execute(
      "UPDATE be_plan_feature_sets SET status='draft' WHERE id=?",
      [wa.set],
    );
    assert.equal((await evaluate("whatsapp.access")).eligible, false);
    await c.execute(
      "UPDATE be_plan_feature_sets SET status='published' WHERE id=?",
      [wa.set],
    );
    await c.execute(
      "DELETE FROM be_plan_features WHERE feature_set_id=? AND feature_code='whatsapp.ai_chatbot'",
      [wa.set],
    );
    assert.equal((await evaluate("whatsapp.ai_chatbot")).eligible, false);
    assert.equal((await evaluate("whatsapp.access")).eligible, true);
    const crm = await grant(
      "ai-powered-crm",
      productContract.features["ai-powered-crm"],
    );
    for (const code of productContract.features["ai-powered-crm"])
      assert.equal((await evaluate(code)).eligible, true, code);
    await c.execute(
      "UPDATE be_entitlement_feature_sets SET feature_set_id=? WHERE entitlement_id=?",
      [crm.set, wa.entitlement],
    );
    assert.equal(
      (await evaluate("whatsapp.access")).eligible,
      false,
      "foreign plan snapshot",
    );
    await c.execute(
      "UPDATE be_entitlement_feature_sets SET feature_set_id=? WHERE entitlement_id=?",
      [wa.set, wa.entitlement],
    );
    assert.equal(
      (await evaluate("integration.access")).eligible,
      false,
      "standalone purchases cannot invent bundle authority",
    );
    for (const status of ["expired", "disabled", "revoked", "suspended"]) {
      await c.execute("UPDATE be_entitlements SET status=? WHERE id=?", [
        status,
        wa.entitlement,
      ]);
      assert.equal((await evaluate("whatsapp.access")).eligible, false, status);
    }
    await c.execute(
      "UPDATE be_entitlements SET status='active',expires_at='2000-01-01' WHERE id=?",
      [wa.entitlement],
    );
    assert.equal(
      (await evaluate("whatsapp.access")).eligible,
      false,
      "expiry time",
    );
    await c.execute(
      "UPDATE be_entitlements SET expires_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY) WHERE id=?",
      [wa.entitlement],
    );
    for (const [state, value] of [
      ["limited", "25"],
      ["limited", "0"],
      ["unlimited", null],
      ["disabled", null],
      ["unconfigured", null],
    ] as const) {
      await c.execute(
        "INSERT INTO be_plan_limits(feature_set_id,limit_code,limit_state,limit_value) VALUES (?,'messages',?,?) ON DUPLICATE KEY UPDATE limit_state=VALUES(limit_state),limit_value=VALUES(limit_value)",
        [wa.set, state, value],
      );
      assert.deepEqual((await evaluate("whatsapp.access")).limits["messages"], {
        state,
        value,
      });
    }
    const bundleCodes = [
      ...productContract.features["whatsapp-ai-chatbot"],
      ...productContract.features["ai-powered-crm"],
      ...productContract.features["all-in-one"],
    ];
    const bundle = await grant("all-in-one", bundleCodes);
    assert.equal(
      (await evaluate("whatsapp.access")).limits["messages"]?.state,
      "conflict",
      "overlapping plans do not invent quota aggregation",
    );
    await c.execute(
      "UPDATE be_entitlements SET status='revoked' WHERE id IN (?,?)",
      [wa.entitlement, crm.entitlement],
    );
    for (const code of bundleCodes) {
      const result = await evaluate(code);
      assert.equal(result.eligible, true, code);
      assert.equal(result.operational, false, code);
    }
    await c.execute(
      "UPDATE be_entitlements SET status='revoked' WHERE business_id=? AND product_code='task-manager'",
      [business],
    );
    assert.equal(
      (await evaluate("task_manager.access")).eligible,
      false,
      "bundle excludes Task Manager",
    );
    assert.equal((await evaluate("missing.feature")).reason, "unknown_feature");
    await assert.rejects(
      evaluate("whatsapp.access", "delete"),
      /read or write/,
    );
    await assert.rejects(
      requireFeature(c, user, business, "whatsapp.access"),
      /not available/,
    );
    await c.execute(
      "UPDATE be_product_memberships SET status='disabled' WHERE id=?",
      [bundle.membership],
    );
    assert.equal(
      (await evaluate("whatsapp.access")).eligible,
      false,
      "disabled contributing membership",
    );
    const [foreign] = await c.execute<RowDataPacket[]>(
      "SELECT id FROM be_users WHERE id<>? LIMIT 1",
      [user],
    );
    assert.ok(foreign.length);
    await assert.rejects(
      evaluateFeature(c, "999999999999", business, "whatsapp.access"),
      /membership/,
    );
    console.log(
      "PASS: real SQL entitlement snapshot publication/subsets, cross-plan denial, complete WhatsApp/CRM/bundle feature maps, inactive/expired grants, five quota representations, overlap conflict and tenant/release denial; fixtures rolled back.",
    );
  } finally {
    await c.rollback();
  }
}
