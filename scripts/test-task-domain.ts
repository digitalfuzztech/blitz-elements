import assert from "node:assert/strict";
import { mkdtemp, readdir, unlink, rmdir, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, isAbsolute } from "node:path";
import type {
  PoolConnection,
  ResultSetHeader,
  RowDataPacket,
} from "mysql2/promise";
import { database } from "../src/backend/database.ts";
import { testConfiguration } from "./migration-test-config.ts";
import { Platform } from "../src/backend/platform.ts";
import { TaskManager } from "../src/backend/task-manager.ts";
import {
  verifyDomainUser,
  type DomainIdentity,
} from "../src/backend/domain-policy.ts";
import { rows } from "../src/backend/admin-common.ts";
import { randomHex, digest } from "../src/backend/crypto.ts";
const config = testConfiguration(),
  db = database(config),
  c = await db.connection();
const temporaryRoot = await realpath(tmpdir()),
  storage = await mkdtemp(join(temporaryRoot, "blitz-ts-upload-"));
const identity = (
  connection: PoolConnection,
  user: string,
): DomainIdentity => ({
  user: (staff) =>
    verifyDomainUser(
      connection,
      { userId: user, version: 1, staff: false },
      staff,
    ),
  audit: (event, actor, business, product, resource) =>
    connection.execute(
      "INSERT INTO be_audit_events(event,actor_id,business_id,product_code,resource_id) VALUES (?,?,?,?,?)",
      [event, actor, business ?? null, product ?? null, resource ?? null],
    ),
  throttle: async (operation) => {
    const key = digest("domain-fixture|" + user + "|" + operation);
    await connection.execute(
      "INSERT INTO be_rate_limits(bucket,attempts,window_start) VALUES (?,1,?) ON DUPLICATE KEY UPDATE attempts=attempts+1",
      [key, Math.floor(Date.now() / 1000)],
    );
  },
});
const createUser = async () => {
  const email = "task-" + randomHex(6) + "@example.invalid";
  const [u] = await c.execute<ResultSetHeader>(
    "INSERT INTO be_users(email,name,password_hash,status,email_verified_at) VALUES (?,'Isolated domain member','fixture-unused-password','active',UTC_TIMESTAMP())",
    [email],
  );
  return String(u.insertId);
};
const tenant = async (user: string) => {
  const [b] = await c.execute<ResultSetHeader>(
    "INSERT INTO be_businesses(name,business_type,currency,staff_count,timezone) VALUES ('Isolated task tenant','Fixture','NPR',1,'UTC')",
  );
  const id = String(b.insertId);
  const [m] = await c.execute<ResultSetHeader>(
    "INSERT INTO be_product_memberships(user_id,business_id,product_code,role) VALUES (?,?,'task-manager','member')",
    [user, id],
  );
  await c.execute(
    "INSERT INTO be_business_products(business_id,product_code,owner_membership_id) VALUES (?,'task-manager',?)",
    [id, m.insertId],
  );
  await c.execute(
    "INSERT INTO be_entitlements(user_id,product_code,business_id,expires_at) VALUES (?,'task-manager',?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 DAY))",
    [user, id],
  );
  return id;
};
// Test only the domain beneath technical launch readiness. The adapter still
// checks real users, versions, memberships, ownership, grants and roles in SQL.
// Production TaskManager receives Platform.authorize, whose launch gate remains closed.
const service = (connection: PoolConnection, user: string) => {
  const principal = identity(connection, user),
    platform = new Platform(connection, principal, config.origin);
  return {
    platform,
    tasks: new TaskManager(
      connection,
      {
        authorize: (code, business, roles) =>
          platform.licensedMembership(code, business, roles),
      },
      principal,
      storage,
    ),
  };
};
try {
  const owner = await createUser(),
    member = await createUser(),
    foreign = await createUser(),
    business = await tenant(owner),
    foreignBusiness = await tenant(foreign);
  await c.execute(
    "INSERT INTO be_product_memberships(user_id,business_id,product_code,role) VALUES (?,?,'task-manager','member')",
    [member, business],
  );
  const { platform, tasks } = service(c, owner);
  await assert.rejects(
    platform.authorize("task-manager", business),
    /not available/,
  );
  const project = await tasks.saveProject(business, {
    name: "Fixture project",
    description: "Scoped project",
    status: "active",
    startDate: "2026-01-01",
    dueDate: "2026-12-31",
  });
  assert.ok(project.id);
  await tasks.projectMember(business, project.id!, { userId: member });
  const definition = {
    projectId: project.id,
    title: "Root task",
    description: "Scoped task",
    status: "todo",
    priority: "normal",
    assigneeId: member,
    estimateHours: 3,
    startDate: "2026-02-01",
    dueDate: "2026-03-01",
  };
  const first = await tasks.saveTask(business, definition),
    second = await tasks.saveTask(business, {
      ...definition,
      title: "Second task",
      assigneeId: owner,
    });
  assert.ok(first.id && second.id);
  await tasks.saveTask(
    business,
    { ...definition, status: "in_progress" },
    first.id,
  );
  await tasks.comment(business, first.id!, { body: "Fixture comment" });
  const detail = await tasks.detail(business, first.id!);
  assert.equal(detail.comments.length, 1);
  assert.equal(detail.task["business_id"], business);
  assert.ok(
    (await tasks.projects(business)).projects.some(
      (p) => String(p["id"]) === project.id,
    ),
  );
  assert.equal(
    (
      await tasks.tasks(
        business,
        new URL("http://localhost/?status=in_progress"),
      )
    ).tasks.length,
    1,
  );
  assert.ok((await tasks.summary(business)).timeline.length >= 2);
  await tasks.dependency(business, second.id!, { dependsOnId: first.id });
  await assert.rejects(
    tasks.dependency(business, first.id!, { dependsOnId: second.id }),
    /cycle/,
  );
  const child = await tasks.saveTask(business, {
    ...definition,
    parentId: first.id,
    title: "Child task",
  });
  await assert.rejects(
    tasks.saveTask(business, { ...definition, parentId: child.id }, first.id),
    /root task/,
  );
  const memberService = service(c, member).tasks;
  await assert.rejects(
    memberService.saveProject(business, { name: "Denied project" }),
  );
  await assert.rejects(
    memberService.saveTask(
      business,
      { ...definition, assigneeId: owner },
      first.id,
    ),
    /assign/,
  );
  const foreignService = service(c, foreign).tasks;
  await assert.rejects(foreignService.detail(business, first.id!));
  await assert.rejects(tasks.detail(foreignBusiness, first.id!));
  await tasks.upload(
    business,
    first.id!,
    new File(["Private fixture attachment"], "../../fixture.txt", {
      type: "text/plain",
    }),
  );
  const attachment = (
    await rows(
      c,
      "SELECT id,storage_name FROM be_attachments WHERE task_id=?",
      [first.id!],
    )
  )[0]!;
  assert.match(String(attachment["storage_name"]), /^[a-f0-9]{64}$/);
  const download = await tasks.download(business, String(attachment["id"]));
  assert.equal(
    download.headers.get("content-type"),
    "application/octet-stream",
  );
  assert.equal(await download.text(), "Private fixture attachment");
  await assert.rejects(
    tasks.upload(
      business,
      first.id!,
      new File(["<html>forbidden</html>"], "fixture.html"),
    ),
  );
  const others = await Promise.all([db.connection(), db.connection()]);
  try {
    await Promise.allSettled(
      others.map((connection, i) =>
        service(connection, owner).tasks.dependency(
          business,
          i ? first.id! : second.id!,
          { dependsOnId: i ? second.id : first.id },
        ),
      ),
    );
    assert.equal(
      (
        await rows(
          c,
          "SELECT task_id FROM be_task_dependencies WHERE task_id IN (?,?)",
          [first.id!, second.id!],
        )
      ).length,
      1,
    );
  } finally {
    for (const connection of others) connection.release();
  }
  console.log(
    "PASS: real SQL Task Manager project/task CRUD, membership and assignment restrictions, filtering, comments, hierarchy, dependency cycle/concurrency, summary, private upload/download and cross-tenant denials. Operational product API remains blocked.",
  );
} finally {
  c.release();
  await db.close();
  const within = relative(temporaryRoot, storage);
  assert.ok(!within.startsWith("..") && !isAbsolute(within));
  for (const name of await readdir(storage)) {
    assert.match(name, /^[a-f0-9]{64}$/);
    await unlink(join(storage, name));
  }
  await rmdir(storage);
}
