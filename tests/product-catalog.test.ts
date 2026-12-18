import { test } from "node:test";
import assert from "node:assert/strict";
import {
  productCatalog,
  featureIds,
  productAppPath,
  limitIds,
  type ProductId,
} from "../src/lib/product-catalog.ts";

test("shared registry retains canonical products and development-only availability", () => {
  const ids: ProductId[] = [
    "task-manager",
    "whatsapp-ai-chatbot",
    "ai-powered-crm",
    "all-in-one",
  ];
  assert.deepEqual(
    productCatalog.map((p) => p.id),
    ids,
  );
  assert.equal(new Set(ids).size, 4);
  assert.equal(productCatalog.filter((p) => p.operational).length, 1);
  assert.equal(productCatalog[1]?.name, "WhatsApp Automation");
  assert.equal(productAppPath("ai-powered-crm"), null);
  assert.equal(productAppPath("all-in-one"), null);
  assert.equal(productAppPath("unknown"), null);
  assert.equal(productAppPath("task-manager"), "/app/task-manager");
});
test("feature and limit identifiers are unique and namespaced", () => {
  assert.equal(featureIds.length, 29);
  assert.equal(new Set(featureIds).size, featureIds.length);
  assert.ok(featureIds.every((f) => /^[a-z_]+\.[a-z_]+$/.test(f)));
  assert.equal(new Set(limitIds).size, 8);
});
