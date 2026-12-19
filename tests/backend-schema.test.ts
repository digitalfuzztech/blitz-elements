import test from "node:test";
import assert from "node:assert/strict";
import { canonicalCheck } from "../scripts/schema-check-expression.ts";
test("schema CHECK comparison preserves literal and boolean grouping while accepting engine formatting", () => {
  assert.equal(
    canonicalCheck(
      "(a='limited' AND b IS NOT NULL) OR (a<>'limited' AND b IS NULL)",
    ),
    canonicalCheck(
      "`a` = 'limited' and `b` is not null or `a` != 'limited' and `b` is null",
    ),
  );
  assert.equal(
    canonicalCheck("((a IS NULL)<>(b IS NULL))"),
    canonicalCheck("a is null <> b is null"),
  );
  assert.notEqual(
    canonicalCheck("a AND (b OR c)"),
    canonicalCheck("a AND b OR c"),
  );
  assert.notEqual(
    canonicalCheck("status='Active'"),
    canonicalCheck("status='active'"),
  );
  assert.notEqual(
    canonicalCheck("NOT(a AND b)"),
    canonicalCheck("NOT a AND b"),
  );
  assert.equal(
    canonicalCheck(
      "NOT(platform_role IS NOT NULL AND membership_id IS NOT NULL)",
    ),
    canonicalCheck("`platform_role` is null or `membership_id` is null"),
  );
});
