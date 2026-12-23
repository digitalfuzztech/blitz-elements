import assert from "node:assert/strict";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { canonicalCheck } from "./schema-check-expression.ts";

// Split top-level table definitions, retaining commas inside CHECKs, enums and keys.
function definitions(source: string) {
  const parts: string[] = [];
  let depth = 0,
    quoted = false,
    start = 0;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === "'" && source[i - 1] !== "\\") {
      if (quoted && source[i + 1] === "'") {
        i++;
        continue;
      }
      quoted = !quoted;
    }
    if (quoted) continue;
    if (char === "(") depth++;
    if (char === ")") depth--;
    if (char === "," && depth === 0) {
      parts.push(source.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(source.slice(start).trim());
  return parts;
}
export async function verifySchema(c: PoolConnection, statements: string[]) {
  const [checkExpressions] = await c.query<RowDataPacket[]>(
    "SELECT TABLE_NAME,CHECK_CLAUSE FROM information_schema.CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE()",
  );
  const normalizeExpression = canonicalCheck;
  const [columns] = await c.query<RowDataPacket[]>(
    "SELECT TABLE_NAME,COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()",
  );
  const [indexes] = await c.query<RowDataPacket[]>(
    "SELECT TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX,COLUMN_NAME,NON_UNIQUE FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX",
  );
  const [constraints] = await c.query<RowDataPacket[]>(
    "SELECT TABLE_NAME,CONSTRAINT_TYPE FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE()",
  );
  const [references] = await c.query<RowDataPacket[]>(
    "SELECT TABLE_NAME,COLUMN_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL",
  );
  let tableCount = 0,
    indexCount = 0,
    fkCount = 0,
    checkCount = 0;
  for (const sql of statements) {
    const table = /^CREATE TABLE (\w+)\s*\(([\s\S]*)\)\s*ENGINE=/i.exec(sql);
    if (!table) continue;
    const name = table[1]!;
    if (statements.includes("DROP TABLE " + name)) {
      assert.equal(
        columns.some((c) => c["TABLE_NAME"] === name),
        false,
        name + " retired",
      );
      continue;
    }
    tableCount++;
    let body = table[2]!;
    // Fold reviewed forward-only schema extensions into the original declaration.
    if (
      name === "be_purchase_onboarding" &&
      statements.some((s) =>
        s.startsWith(
          "ALTER TABLE be_purchase_onboarding MODIFY order_id BIGINT UNSIGNED NULL, ADD complimentary_grant_id",
        ),
      )
    ) {
      body =
        body.replace(
          "order_id BIGINT UNSIGNED NOT NULL UNIQUE",
          "order_id BIGINT UNSIGNED NULL UNIQUE",
        ) +
        ", complimentary_grant_id CHAR(32) NULL UNIQUE, FOREIGN KEY(complimentary_grant_id) REFERENCES be_complimentary_grants(id), CHECK((order_id IS NOT NULL AND complimentary_grant_id IS NULL) OR (order_id IS NULL AND complimentary_grant_id IS NOT NULL))";
      const [nullability] = await c.query<RowDataPacket[]>(
        "SELECT IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='be_purchase_onboarding' AND COLUMN_NAME='order_id'",
      );
      assert.equal(nullability[0]?.["IS_NULLABLE"], "YES");
    }
    if (
      name === "be_account_setup_grants" &&
      statements.includes(
        "ALTER TABLE be_account_setup_grants DROP CONSTRAINT CONSTRAINT_1, ADD CHECK(purpose='recovery')",
      )
    )
      body = body.replace(
        "CHECK(purpose IN ('tester','recovery'))",
        "CHECK(purpose='recovery')",
      );
    const parts = definitions(body);
    const expectedColumns: string[] = [];
    const expectedIndexes: { columns: string[]; unique: boolean }[] = [];
    for (const part of parts) {
      const key =
        /^(?:CONSTRAINT \w+\s+)?(PRIMARY KEY|UNIQUE(?: KEY| INDEX)?|INDEX|KEY)\s*(?:\w+\s*)?\(([^)]+)\)/i.exec(
          part,
        );
      if (key)
        expectedIndexes.push({
          columns: key[2]!.split(",").map((v) => v.trim().replaceAll("`", "")),
          unique: /PRIMARY|UNIQUE/i.test(key[1]!),
        });
      if (
        /^(?:CONSTRAINT|PRIMARY|UNIQUE|INDEX|KEY|FOREIGN|CHECK)\b/i.test(part)
      )
        continue;
      const column = /^(\w+)\s/.exec(part)?.[1];
      assert.ok(column, name + " column declaration");
      expectedColumns.push(column);
      if (/\bPRIMARY KEY\b|\bUNIQUE\b/i.test(part))
        expectedIndexes.push({ columns: [column], unique: true });
    }
    assert.deepEqual(
      columns
        .filter((v) => v["TABLE_NAME"] === name)
        .map((v) => String(v["COLUMN_NAME"]))
        .sort(),
      expectedColumns.sort(),
      name + " columns",
    );
    const actualIndexes = new Map<
      string,
      { columns: string[]; unique: boolean }
    >();
    for (const row of indexes.filter((v) => v["TABLE_NAME"] === name)) {
      const key = String(row["INDEX_NAME"]);
      const value = actualIndexes.get(key) ?? {
        columns: [],
        unique: Number(row["NON_UNIQUE"]) === 0,
      };
      value.columns.push(String(row["COLUMN_NAME"]));
      actualIndexes.set(key, value);
    }
    for (const expected of expectedIndexes) {
      assert.ok(
        [...actualIndexes.values()].some(
          (actual) =>
            actual.unique === expected.unique &&
            actual.columns.join(",") === expected.columns.join(","),
        ),
        name + " index " + expected.columns.join(","),
      );
      indexCount++;
    }
    for (const reference of body.matchAll(
      /FOREIGN KEY\s*\(([^)]+)\)\s*REFERENCES\s+(\w+)\s*\(([^)]+)\)/gi,
    )) {
      const local = reference[1]!.split(",").map((v) => v.trim()),
        remote = reference[3]!.split(",").map((v) => v.trim());
      for (let i = 0; i < local.length; i++)
        assert.ok(
          references.some(
            (r) =>
              r["TABLE_NAME"] === name &&
              r["COLUMN_NAME"] === local[i] &&
              r["REFERENCED_TABLE_NAME"] === reference[2] &&
              r["REFERENCED_COLUMN_NAME"] === remote[i],
          ),
          name + " foreign key " + local[i],
        );
    }
    for (const [kind, pattern] of [
      ["FOREIGN KEY", /FOREIGN KEY\s*\(/gi],
      ["CHECK", /\bCHECK\s*\(/gi],
    ] as const) {
      const count = [...body.matchAll(pattern)].length;
      assert.equal(
        constraints.filter(
          (r) => r["TABLE_NAME"] === name && r["CONSTRAINT_TYPE"] === kind,
        ).length,
        count,
        name + " " + kind + " count",
      );
      if (kind === "FOREIGN KEY") fkCount += count;
      else checkCount += count;
    }
    for (const check of body.matchAll(/\bCHECK\s*\(/gi)) {
      const start = check.index! + check[0].length;
      let depth = 1,
        quoted = false,
        end = start;
      for (; end < body.length; end++) {
        const char = body[end];
        if (char === "'" && body[end - 1] !== "\\") {
          if (quoted && body[end + 1] === "'") {
            end++;
            continue;
          }
          quoted = !quoted;
        }
        if (quoted) continue;
        if (char === "(") depth++;
        if (char === ")" && --depth === 0) break;
      }
      const expected = normalizeExpression(body.slice(start, end));
      assert.ok(
        checkExpressions.some(
          (row) =>
            row["TABLE_NAME"] === name &&
            normalizeExpression(String(row["CHECK_CLAUSE"])) === expected,
        ),
        name +
          " CHECK expression " +
          expected +
          " versus " +
          JSON.stringify(
            checkExpressions
              .filter((row) => row["TABLE_NAME"] === name)
              .map((row) => String(row["CHECK_CLAUSE"])),
          ),
      );
    }
  }
  console.log(
    `PASS: live schema matches ${tableCount} declared tables, their columns, ${indexCount} declared indexes, ${fkCount} foreign-key relationships and ${checkCount} CHECK constraints.`,
  );
}
