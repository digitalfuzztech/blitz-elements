// One-time, explicitly approved local preservation operation. Never a startup hook.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import {
  createConnection,
  type Connection,
  type RowDataPacket,
  type ResultSetHeader,
} from "mysql2/promise";
import { configuration } from "../src/backend/config.ts";
import { applyMigrations, migrationPlan } from "../src/backend/migrations.ts";
import { open, seal, randomHex } from "../src/backend/crypto.ts";

let stage = "authorization";
type SqlValue = string | number | boolean | null | Buffer | Date;
function sqlValue(value: unknown): SqlValue {
  assert.ok(
    value === null ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean" ||
      Buffer.isBuffer(value) ||
      value instanceof Date,
  );
  return value;
}
async function main() {
  assert.ok(
    process.platform === "win32" &&
      process.argv.includes("--approved-local-preservation"),
  );
  const root = join(process.env["LOCALAPPDATA"]!, "BlitzElements");
  const load = (file: string) =>
    JSON.parse(readFileSync(join(root, file), "utf8").replace(/^\uFEFF/, ""));
  const primary = load("native/owner.json"),
    source = load("phase3/development.json"),
    smtp = load("phase3/smtp-manual.json");
  const email = String(smtp.BLITZ_PHASE31_SMTP_RECIPIENTS).trim().toLowerCase();
  assert.ok(email && !email.includes(","));
  const proofArg = process.argv.find((v) => v.startsWith("--verified-backup="));
  assert.ok(proofArg);
  const proof = JSON.parse(readFileSync(proofArg.slice(18), "utf8"));
  assert.ok(
    proof.restorationVerified &&
      proof.primaryUnchanged &&
      proof.primary === "blitz-new-dev-testing",
  );
  assert.ok(
    Date.now() - Date.parse(proof.createdUtc) < 3600000,
    "Fresh verified backup required",
  );
  assert.equal(
    createHash("sha256").update(readFileSync(proof.backup)).digest("hex"),
    proof.sha256,
  );
  const config = configuration(primary);
  assert.ok(
    config.localDevelopment && config.database === "blitz-new-dev-testing",
  );
  assert.equal(source.DB_NAME, "blitz_phase3_test");
  assert.equal(source.DB_HOST, "127.0.0.1");
  assert.equal(source.DB_PORT, "3306");
  const options = {
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
    multipleStatements: false,
  };
  const dst = await createConnection({ ...config.connection, ...options });
  const src = await createConnection({
    ...config.connection,
    database: source.DB_NAME,
    ...options,
  });
  const q = async (c: Connection, sql: string, values: SqlValue[] = []) =>
    (await c.execute<RowDataPacket[]>(sql, values))[0];
  const insert = async (
    table: string,
    row: Record<string, unknown>,
    auto = false,
  ) => {
    assert.match(table, /^be_[a-z0-9_]+$/);
    const record = { ...row };
    if (auto) delete record["id"];
    const fields = Object.keys(record);
    assert.ok(fields.every((f) => /^[a-z_]+$/.test(f)));
    const [result] = await dst.execute<ResultSetHeader>(
      `INSERT INTO ${table} (${fields.map((f) => "`" + f + "`").join(",")}) VALUES (${fields.map(() => "?").join(",")})`,
      fields.map((f) => sqlValue(record[f])),
    );
    return String(result.insertId);
  };
  const digestRows = (r: RowDataPacket[]) =>
    r
      .map((v) => createHash("sha256").update(JSON.stringify(v)).digest("hex"))
      .sort();
  try {
    for (const [c, name] of [
      [dst, config.database],
      [src, source.DB_NAME],
    ] as const) {
      const [r] = await q(
        c,
        "SELECT DATABASE() AS db,VERSION() AS version,@@basedir AS base,@@port AS port",
      );
      assert.ok(r);
      assert.ok(
        r["db"] === name &&
          r["version"] === "10.4.32-MariaDB" &&
          Number(r["port"]) === 3306 &&
          String(r["base"])
            .replaceAll("\\", "/")
            .toLowerCase()
            .replace(/\/$/, "") === "c:/xampp/mysql",
      );
    }
    await src.query("SET SESSION TRANSACTION READ ONLY");
    await src.query("START TRANSACTION WITH CONSISTENT SNAPSHOT");
    const [lock] = await q(
      dst,
      "SELECT GET_LOCK('blitz_local_consolidation',5) AS acquired",
    );
    assert.equal(Number(lock?.["acquired"]), 1);
    stage = "preservation snapshot";
    const originals: Record<string, RowDataPacket[]> = {};
    for (const t of await q(dst, "SHOW TABLES")) {
      const table = String(Object.values(t)[0]);
      assert.match(table, /^be_[a-z0-9_]+$/);
      originals[table] = await q(dst, `SELECT * FROM ${table}`);
    }
    const ledger = originals["be_schema_migrations"]!;
    const plan = await migrationPlan();
    assert.equal(ledger.length, 14);
    assert.ok(
      ledger.every((r) =>
        plan.some(
          (p) =>
            p.version === r["version"] &&
            p.checksum === r["checksum"] &&
            r["completed_at"],
        ),
      ),
    );
    assert.equal(
      (await q(dst, "SELECT id FROM be_users WHERE LOWER(email)=?", [email]))
        .length,
      0,
    );
    const users = await q(src, "SELECT * FROM be_users WHERE LOWER(email)=?", [
      email,
    ]);
    assert.equal(users.length, 1);
    const user = users[0]!;
    const uid = user["id"];
    assert.ok(
      user["status"] === "active" &&
        String(user["password_hash"]).startsWith("$argon2id$"),
    );
    assert.equal(
      (await q(src, "SELECT * FROM be_platform_roles WHERE user_id=?", [uid]))
        .length,
      0,
    );
    const checkouts = await q(
      src,
      "SELECT mc.* FROM be_mock_checkouts mc JOIN be_orders o ON o.id=mc.order_id WHERE o.user_id=?",
      [uid],
    );
    const real = checkouts.filter(
      (r) =>
        !["Authorized SMTP Acceptance", "Development Subscriber"].includes(
          String(r["customer_name"]),
        ),
    );
    assert.equal(real.length, 1);
    const checkout = real[0]!,
      oid = checkout["order_id"];
    const [order] = await q(
      src,
      "SELECT * FROM be_orders WHERE id=? AND user_id=?",
      [oid, uid],
    );
    assert.ok(order && order["status"] === "paid");
    const [entitlement] = await q(
      src,
      "SELECT * FROM be_entitlements WHERE order_id=? AND user_id=?",
      [oid, uid],
    );
    assert.ok(
      entitlement &&
        entitlement["expires_at"] === "2027-01-19 04:28:54" &&
        entitlement["status"] === "active",
    );
    const bid = entitlement["business_id"];
    const [membership] = await q(
      src,
      "SELECT * FROM be_memberships WHERE user_id=? AND business_id=?",
      [uid, bid],
    );
    assert.ok(
      membership &&
        membership["role"] === "main_owner" &&
        membership["status"] === "active",
    );
    const [business] = await q(src, "SELECT * FROM be_businesses WHERE id=?", [
      bid,
    ]);
    const [identity] = await q(
      src,
      "SELECT * FROM be_business_identity WHERE business_id=?",
      [bid],
    );
    assert.ok(business && identity);
    assert.equal(
      (
        await q(
          dst,
          "SELECT business_id FROM be_business_identity WHERE namespace=?",
          [identity["namespace"]],
        )
      ).length,
      0,
    );
    const [mfa] = await q(src, "SELECT * FROM be_mfa WHERE user_id=?", [uid]);
    assert.ok(mfa?.["verified_at"]);
    const secret = await open(
      String(mfa["secret_cipher"]),
      source.MFA_ENCRYPTION_KEY,
    );
    const cipher = await seal(secret, primary.MFA_ENCRYPTION_KEY);
    assert.equal(await open(cipher, primary.MFA_ENCRYPTION_KEY), secret);
    const [sourcePlan] = await q(src, "SELECT * FROM be_plans WHERE id=?", [
      order["plan_id"],
    ]);
    assert.ok(
      sourcePlan &&
        Number(sourcePlan["amount_minor"]) === 10000 &&
        sourcePlan["currency"] === "NPR" &&
        Number(sourcePlan["duration_days"]) === 30,
    );
    stage = "additive migrations";
    await applyMigrations(
      dst as unknown as Parameters<typeof applyMigrations>[0],
    );
    assert.equal(
      (await q(dst, "SELECT * FROM be_schema_migrations")).length,
      16,
    );
    for (const [table, before] of Object.entries(originals))
      if (table !== "be_schema_migrations")
        assert.deepEqual(
          digestRows(await q(dst, `SELECT * FROM ${table}`)),
          digestRows(before),
        );
    stage = "atomic subscriber transfer";
    await dst.beginTransaction();
    const newUid = await insert("be_users", user, true);
    const newBid = await insert("be_businesses", business, true);
    await insert("be_business_identity", { ...identity, business_id: newBid });
    const newMid = await insert(
      "be_memberships",
      { ...membership, user_id: newUid, business_id: newBid },
      true,
    );
    const [ownership] = await q(
      src,
      "SELECT * FROM be_ownership WHERE business_id=? AND membership_id=?",
      [bid, membership["id"]],
    );
    assert.ok(ownership);
    await insert("be_ownership", {
      ...ownership,
      business_id: newBid,
      membership_id: newMid,
    });
    for (const r of await q(src, "SELECT * FROM be_contacts WHERE user_id=?", [
      uid,
    ]))
      await insert("be_contacts", { ...r, user_id: newUid });
    const identifiers = new Map<string, string>();
    for (const r of await q(
      src,
      "SELECT * FROM be_login_identifiers WHERE user_id=?",
      [uid],
    )) {
      assert.ok(
        !r["membership_id"] ||
          String(r["membership_id"]) === String(membership["id"]),
      );
      identifiers.set(
        String(r["id"]),
        await insert(
          "be_login_identifiers",
          {
            ...r,
            user_id: newUid,
            membership_id: r["membership_id"] ? newMid : null,
          },
          true,
        ),
      );
    }
    await insert("be_mfa", { ...mfa, user_id: newUid, secret_cipher: cipher });
    const codes = await q(
      src,
      "SELECT * FROM be_recovery_codes WHERE user_id=?",
      [uid],
    );
    for (const r of codes)
      await insert("be_recovery_codes", { ...r, user_id: newUid }, true);
    const devices = await q(
      src,
      "SELECT * FROM be_trusted_devices WHERE user_id=?",
      [uid],
    );
    for (const r of devices) {
      const mapped = identifiers.get(String(r["identifier_id"]));
      assert.ok(mapped);
      await insert("be_trusted_devices", {
        ...r,
        id: randomHex(16),
        user_id: newUid,
        identifier_id: mapped,
        membership_id: r["membership_id"] ? newMid : null,
      });
    }
    const productMemberships = new Map<string, string>();
    for (const r of await q(
      src,
      "SELECT * FROM be_product_memberships WHERE user_id=? AND business_id=?",
      [uid, bid],
    ))
      productMemberships.set(
        String(r["id"]),
        await insert(
          "be_product_memberships",
          { ...r, user_id: newUid, business_id: newBid },
          true,
        ),
      );
    for (const r of await q(
      src,
      "SELECT * FROM be_business_products WHERE business_id=?",
      [bid],
    )) {
      const mapped = productMemberships.get(String(r["owner_membership_id"]));
      assert.ok(mapped);
      await insert("be_business_products", {
        ...r,
        business_id: newBid,
        owner_membership_id: mapped,
      });
    }
    const newPlan = await insert(
      "be_plans",
      { ...sourcePlan, name: "Manual development plan · NPR 100 / 30 days" },
      true,
    );
    const featureSets = new Map<string, string>();
    for (const r of await q(
      src,
      "SELECT * FROM be_plan_feature_sets WHERE plan_id=?",
      [sourcePlan["id"]],
    )) {
      const fs = await insert(
        "be_plan_feature_sets",
        { ...r, plan_id: newPlan },
        true,
      );
      featureSets.set(String(r["id"]), fs);
      for (const t of ["be_plan_features", "be_plan_limits"])
        for (const f of await q(
          src,
          `SELECT * FROM ${t} WHERE feature_set_id=?`,
          [r["id"]],
        ))
          await insert(t, { ...f, feature_set_id: fs });
    }
    for (const r of await q(
      src,
      "SELECT * FROM be_plan_settings WHERE plan_id=?",
      [sourcePlan["id"]],
    ))
      await insert("be_plan_settings", {
        ...r,
        plan_id: newPlan,
        active_feature_set_id:
          featureSets.get(String(r["active_feature_set_id"])) ?? null,
      });
    await insert("be_mock_plan_policy", {
      plan_id: newPlan,
      label: "Authorized manual development · non-charging",
      enabled: 1,
    });
    const newOid = await insert(
      "be_orders",
      { ...order, user_id: newUid, business_id: newBid, plan_id: newPlan },
      true,
    );
    for (const r of await q(src, "SELECT * FROM be_payments WHERE order_id=?", [
      oid,
    ])) {
      assert.equal(r["provider"], "mock-development");
      await insert("be_payments", { ...r, order_id: newOid }, true);
    }
    const newEid = await insert(
      "be_entitlements",
      {
        ...entitlement,
        user_id: newUid,
        business_id: newBid,
        order_id: newOid,
      },
      true,
    );
    for (const r of await q(
      src,
      "SELECT * FROM be_order_feature_sets WHERE order_id=?",
      [oid],
    ))
      await insert("be_order_feature_sets", {
        ...r,
        order_id: newOid,
        feature_set_id: featureSets.get(String(r["feature_set_id"])),
      });
    for (const r of await q(
      src,
      "SELECT * FROM be_entitlement_feature_sets WHERE entitlement_id=?",
      [entitlement["id"]],
    ))
      await insert("be_entitlement_feature_sets", {
        ...r,
        entitlement_id: newEid,
        feature_set_id: featureSets.get(String(r["feature_set_id"])),
      });
    await insert("be_mock_checkouts", {
      ...checkout,
      plan_id: newPlan,
      order_id: newOid,
      authenticated_user_id: checkout["authenticated_user_id"] ? newUid : null,
      browser_key: randomHex(32),
    });
    for (const r of await q(
      src,
      "SELECT * FROM be_mock_payment_attempts WHERE checkout_id=?",
      [checkout["id"]],
    ))
      await insert("be_mock_payment_attempts", r);
    const logos = new Map<string, string>();
    for (const r of await q(
      src,
      "SELECT * FROM be_onboarding_logos WHERE user_id=?",
      [uid],
    )) {
      const id = randomHex(16);
      logos.set(String(r["id"]), id);
      await insert("be_onboarding_logos", { ...r, id, user_id: newUid });
    }
    for (const r of await q(
      src,
      "SELECT * FROM be_business_profiles WHERE business_id=? AND owner_user_id=?",
      [bid, uid],
    ))
      await insert("be_business_profiles", {
        ...r,
        business_id: newBid,
        owner_user_id: newUid,
        logo_id: r["logo_id"] ? logos.get(String(r["logo_id"])) : null,
      });
    const [onboarding] = await q(
      src,
      "SELECT * FROM be_purchase_onboarding WHERE user_id=?",
      [uid],
    );
    assert.ok(onboarding?.["completed_at"] && onboarding["password_set_at"]);
    await insert("be_purchase_onboarding", {
      ...onboarding,
      user_id: newUid,
      order_id: newOid,
      business_id: newBid,
      credential_hash: "!consumed",
      credential_expires_at: 0,
      verification_hash: randomHex(32),
      verification_expires_at: 0,
      verification_used_at: onboarding["verification_used_at"] ?? 0,
      draft: null,
      outbox_id: null,
      logo_id: onboarding["logo_id"]
        ? logos.get(String(onboarding["logo_id"]))
        : null,
    });
    // History is scoped to this actor/business. Omit purchase events for the excluded QA order.
    const idMap = new Map([
      [String(oid), newOid],
      [String(entitlement["id"]), newEid],
      [String(uid), newUid],
      [String(bid), newBid],
    ]);
    const excluded = new Set(
      checkouts.filter((r) => r !== checkout).map((r) => String(r["order_id"])),
    );
    const excludedCheckouts = checkouts
      .filter((r) => r !== checkout)
      .map((r) => String(r["id"]));
    for (const r of await q(
      src,
      "SELECT * FROM be_audit_events WHERE actor_id=? OR business_id=?",
      [uid, bid],
    )) {
      if (r["actor_id"] && String(r["actor_id"]) !== String(uid)) continue;
      if (
        excludedCheckouts.some(
          (id) =>
            String(r["resource_id"]) === id ||
            String(r["resource_id"]).startsWith(id + "/"),
        )
      )
        continue;
      if (
        /purchase|payment|order|entitlement/.test(String(r["event"])) &&
        r["resource_id"] &&
        excluded.has(String(r["resource_id"]))
      )
        continue;
      await insert(
        "be_audit_events",
        {
          ...r,
          actor_id: r["actor_id"] ? newUid : null,
          business_id: r["business_id"] ? newBid : null,
          resource_id: r["resource_id"]
            ? (idMap.get(String(r["resource_id"])) ?? r["resource_id"])
            : null,
        },
        true,
      );
    }
    for (const r of await q(
      src,
      "SELECT * FROM be_security_events WHERE user_id=?",
      [uid],
    ))
      await insert("be_security_events", {
        ...r,
        id: randomHex(16),
        user_id: newUid,
        business_id: r["business_id"] ? newBid : null,
      });
    await insert("be_audit_events", {
      actor_id: newUid,
      event: "development.subscriber_preserved",
      business_id: newBid,
      product_code: order["product_code"],
      resource_id: newOid,
    });
    stage = "precommit preservation verification";
    const [saved] = await q(dst, "SELECT * FROM be_users WHERE id=?", [newUid]);
    assert.equal(saved?.["password_hash"], user["password_hash"]);
    const [savedMfa] = await q(dst, "SELECT * FROM be_mfa WHERE user_id=?", [
      newUid,
    ]);
    assert.equal(
      await open(
        String(savedMfa?.["secret_cipher"]),
        primary.MFA_ENCRYPTION_KEY,
      ),
      secret,
    );
    assert.equal(savedMfa?.["last_step"], mfa["last_step"]);
    const savedCodes = await q(
      dst,
      "SELECT code_hash,used_at FROM be_recovery_codes WHERE user_id=?",
      [newUid],
    );
    assert.deepEqual(
      digestRows(savedCodes),
      digestRows(
        codes.map(
          (r) =>
            ({
              code_hash: r["code_hash"],
              used_at: r["used_at"],
            }) as RowDataPacket,
        ),
      ),
    );
    const [savedEnt] = await q(
      dst,
      "SELECT expires_at FROM be_entitlements WHERE id=?",
      [newEid],
    );
    assert.equal(savedEnt?.["expires_at"], entitlement["expires_at"]);
    assert.equal(
      (await q(dst, "SELECT id FROM be_orders WHERE user_id=?", [newUid]))
        .length,
      1,
    );
    for (const [table, before] of Object.entries(originals)) {
      if (table === "be_schema_migrations") continue;
      const after = digestRows(await q(dst, `SELECT * FROM ${table}`));
      assert.ok(
        digestRows(before).every((hash) => after.includes(hash)),
        "Original primary records must remain identical",
      );
    }
    await dst.commit();
    const result = {
      database: config.database,
      migrations: 16,
      subscriberTransferred: true,
      permanentPasswordHashIdentical: true,
      authenticatorSecretPreserved: true,
      primaryKeyUnchanged: true,
      recoveryCodesPreserved: savedCodes.length,
      trustedDeviceRecordsPreserved: devices.length,
      originalPrimaryRecordsIdentical: true,
      genuineOrders: 1,
      qaOrdersTransferred: 0,
      originalExpiry: entitlement["expires_at"],
      sourceReadOnly: true,
      noSessionsOrRecoveryTokensImported: true,
      newIds: {
        user: newUid,
        business: newBid,
        order: newOid,
        entitlement: newEid,
        plan: newPlan,
      },
      verifiedBackup: proof.backup,
    };
    writeFileSync(
      join(root, "consolidation/preservation-result.json"),
      JSON.stringify(result, null, 2),
      { mode: 0o600 },
    );
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    await dst.rollback();
    throw error;
  } finally {
    await src.rollback();
    await src.end();
    await dst
      .query("SELECT RELEASE_LOCK('blitz_local_consolidation')")
      .catch(() => {});
    await dst.end();
  }
}
main().catch(() => {
  console.error(
    "Local preservation stopped at " +
      stage +
      ". No automatic destructive recovery. Sensitive details suppressed.",
  );
  process.exitCode = 1;
});
