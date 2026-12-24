import assert from "node:assert/strict";
import {
  mkdtemp,
  writeFile,
  realpath,
  readdir,
  readFile,
  unlink,
  rmdir,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
  PoolConnection,
  ResultSetHeader,
  RowDataPacket,
} from "mysql2/promise";
import { database } from "../src/backend/database.ts";
import { testConfiguration } from "./migration-test-config.ts";
import { Platform } from "../src/backend/platform.ts";
import {
  verifyDomainUser,
  type DomainIdentity,
} from "../src/backend/domain-policy.ts";
import { rateLimit } from "../src/backend/rate-limits.ts";
import { randomHex } from "../src/backend/crypto.ts";

const config = testConfiguration(),
  db = database(config),
  c = await db.connection();
const spool = await mkdtemp(
  join(await realpath(tmpdir()), "blitz-platform-mail-"),
);
const previous = Object.fromEntries(
  ["APP_ENV", "MAIL_TRANSPORT", "MAIL_SPOOL_PATH"].map((key) => [
    key,
    process.env[key],
  ]),
);
process.env["APP_ENV"] = "test";
process.env["MAIL_TRANSPORT"] = "spool";
process.env["MAIL_SPOOL_PATH"] = spool;
// Test adapter omits only the launch gate. All user/version/staff, SQL membership,
// entitlement, role and ownership checks remain actual Platform implementation.
class DomainFixturePlatform extends Platform {
  override authorize(code: string, business: string, roles: string[] = []) {
    return this.licensedMembership(code, business, roles);
  }
}
const identity = (
  connection: PoolConnection,
  user: string,
  staff = false,
): DomainIdentity => ({
  user: (expectedStaff) =>
    verifyDomainUser(
      connection,
      { userId: user, version: 1, staff },
      expectedStaff,
    ),
  audit: (event, actor, business, product, resource) =>
    connection.execute(
      "INSERT INTO be_audit_events(event,actor_id,business_id,product_code,resource_id) VALUES (?,?,?,?,?)",
      [event, actor, business ?? null, product ?? null, resource ?? null],
    ),
  throttle: (operation) =>
    rateLimit(connection, "platform-fixture|" + user + "|" + operation, 100),
});
const read = async (sql: string, args: (string | number)[] = []) => {
  const [rows] = await c.execute<RowDataPacket[]>(sql, args);
  return rows;
};
const user = async () => {
  const email = "platform-" + randomHex(6) + "@example.invalid";
  const [r] = await c.execute<ResultSetHeader>(
    "INSERT INTO be_users(email,name,password_hash,status,email_verified_at) VALUES (?,'Platform fixture','unused-domain-fixture','active',UTC_TIMESTAMP())",
    [email],
  );
  return { id: String(r.insertId), email };
};
const tokenFor = async (email: string) => {
  for (const file of await readdir(spool)) {
    assert.match(file, /^[a-f0-9]{32}\.json$/);
    const message = JSON.parse(await readFile(join(spool, file), "utf8")) as {
      to: string;
      body: string;
    };
    if (message.to === email)
      return new URL(message.body).searchParams.get("token")!;
  }
  throw Error("Controlled invitation delivery missing.");
};
try {
  const owner = await user(),
    invited = await user(),
    outsider = await user(),
    staff = await user();
  await c.execute(
    "INSERT INTO be_platform_administrators(user_id) VALUES (?)",
    [staff.id],
  );
  await c.execute(
    "INSERT INTO be_entitlements(user_id,product_code,expires_at) VALUES (?,'task-manager',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY))",
    [owner.id],
  );
  const settings = {
    product: "task-manager",
    name: "Platform test business",
    businessType: "Fixture",
    currency: "NPR",
    annualAmountMinor: 100,
    staffCount: 2,
    timezone: "UTC",
  };
  const created = await Promise.allSettled(
    [0, 1].map(async () => {
      const worker = await db.connection();
      try {
        return await new DomainFixturePlatform(
          worker,
          identity(worker, owner.id),
          config.origin,
        ).setup(settings);
      } finally {
        worker.release();
      }
    }),
  );
  assert.equal(
    created.filter((r) => r.status === "fulfilled").length,
    1,
    "one grant can allocate only one business",
  );
  const completed = created.find((r) => r.status === "fulfilled");
  assert.ok(completed?.status === "fulfilled");
  const business = completed.value.businessId;
  const main = new DomainFixturePlatform(
    c,
    identity(c, owner.id),
    config.origin,
  );
  const member = new DomainFixturePlatform(
    c,
    identity(c, invited.id),
    config.origin,
  );
  const foreign = new DomainFixturePlatform(
    c,
    identity(c, outsider.id),
    config.origin,
  );
  const admin = new DomainFixturePlatform(
    c,
    identity(c, staff.id, true),
    config.origin,
  );
  const productionGate = new Platform(c, identity(c, owner.id), config.origin);
  await assert.rejects(
    productionGate.settings("task-manager", business),
    /not available/,
  );
  assert.equal((await main.settings("task-manager", business)).role, "owner");
  assert.ok((await main.portal()).access.memberships.length === 1);
  await main.updateSettings("task-manager", business, {
    name: "Updated domain business",
    currency: "NPR",
    staffCount: 2,
    annualAmountMinor: 100,
  });
  assert.equal(
    (await read("SELECT name FROM be_businesses WHERE id=?", [business]))[0]?.[
      "name"
    ],
    "Updated domain business",
  );
  await assert.rejects(
    main.updateSettings("task-manager", business, settings),
    /review/,
  );
  await assert.rejects(
    foreign.settings("task-manager", business),
    /membership/,
  );
  const invitation = await main.invite("task-manager", business, {
    email: invited.email,
    role: "manager",
  });
  const token = await tokenFor(invited.email);
  await assert.rejects(foreign.accept({ token }), /another account/);
  await member.accept({ token });
  await assert.rejects(member.accept({ token }), /invalid/);
  const membership = String(
    (
      await read(
        "SELECT id FROM be_product_memberships WHERE user_id=? AND business_id=?",
        [invited.id, business],
      )
    )[0]?.["id"],
  );
  const originalMembership = String(
    (
      await read(
        "SELECT id FROM be_product_memberships WHERE user_id=? AND business_id=?",
        [owner.id, business],
      )
    )[0]?.["id"],
  );
  assert.equal(
    (await member.settings("task-manager", business)).role,
    "manager",
  );
  await assert.rejects(
    member.invite("task-manager", business, {
      email: outsider.email,
      role: "manager",
    }),
  );
  await main.member("task-manager", business, membership, {
    role: "viewer",
    status: "active",
  });
  await assert.rejects(
    member.updateSettings("task-manager", business, {
      ...settings,
      name: "Denied viewer",
    }),
  );
  await assert.rejects(
    main.member("task-manager", business, originalMembership, {
      role: "viewer",
      status: "disabled",
    }),
    /Transfer/,
  );
  await main.transfer("task-manager", business, { membershipId: membership });
  assert.equal((await member.settings("task-manager", business)).role, "owner");
  await assert.rejects(
    main.transfer("task-manager", business, {
      membershipId: originalMembership,
    }),
  );
  await member.transfer("task-manager", business, {
    membershipId: originalMembership,
  });
  const revoked = await main.invite("task-manager", business, {
    email: outsider.email,
    role: "viewer",
  });
  const revokedToken = await tokenFor(outsider.email);
  await main.revoke("task-manager", business, revoked.id);
  await assert.rejects(foreign.accept({ token: revokedToken }), /invalid/);
  await main.typeRequest("task-manager", business, {
    businessType: "Reviewed fixture",
  });
  await assert.rejects(main.admin());
  const request = (await admin.admin()).requests.find(
    (r) => String(r["business_id"]) === business,
  );
  assert.ok(request);
  await admin.review(String(request["id"]), { status: "approved" });
  assert.equal(
    (
      await read("SELECT business_type FROM be_businesses WHERE id=?", [
        business,
      ])
    )[0]?.["business_type"],
    "Reviewed fixture",
  );
  await assert.rejects(
    admin.review(String(request["id"]), { status: "approved" }),
    /not found/,
  );
  await assert.rejects(
    main.setup({ ...settings, product: "ai-powered-crm" }),
    /not available/,
  );
  await assert.rejects(main.setup(settings), /unallocated/);
  const blocker = join(spool, randomHex(16) + ".json");
  await writeFile(blocker, "", { mode: 0o600 });
  process.env["MAIL_SPOOL_PATH"] = join(blocker, "unavailable");
  await assert.rejects(
    main.invite("task-manager", business, {
      email: "failed-" + randomHex(6) + "@example.invalid",
      role: "viewer",
    }),
  );
  const failed = (
    await read(
      "SELECT revoked_at FROM be_invitations WHERE business_id=? AND id>? ORDER BY id DESC LIMIT 1",
      [business, invitation.id],
    )
  )[0];
  assert.ok(
    failed?.["revoked_at"],
    "failed mail delivery revokes the legacy invitation",
  );
  assert.ok(
    (
      await read("SELECT id FROM be_audit_events WHERE business_id=?", [
        business,
      ])
    ).length >= 7,
  );
  console.log(
    "PASS: legacy Platform real SQL setup allocation concurrency, settings, invitations/delivery failure, acceptance/replay, member roles, ownership transfer, admin review, audit and tenant denials below unchanged public release boundary.",
  );
} finally {
  c.release();
  await db.close();
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  for (const file of await readdir(spool)) {
    assert.match(file, /^[a-f0-9]{32}\.json$/);
    await unlink(join(spool, file));
  }
  await rmdir(spool);
}
