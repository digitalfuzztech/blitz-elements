import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { execFileSync } from "node:child_process";
import {
  mkdtemp,
  mkdir,
  cp,
  rm,
  realpath,
  readdir,
  readFile,
  writeFile,
  unlink,
  rmdir,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { database } from "../src/backend/database.ts";
import { testConfiguration } from "./migration-test-config.ts";
import { enqueue } from "../src/backend/mail.ts";
import { passwordVerify, randomHex } from "../src/backend/crypto.ts";
import type { RowDataPacket } from "mysql2/promise";
const config = testConfiguration(),
  db = database(config),
  client = await db.connection();
const temporary = await mkdtemp(join(tmpdir(), "blitz-packaged-operators-"));
const workdir = join(temporary, "work"),
  capture = join(temporary, "capture");
await mkdir(workdir);
await mkdir(capture);
const staged = join(temporary, "runtime");
await cp(
  fileURLToPath(new URL("../.output/server/", import.meta.url)),
  join(staged, "server"),
  { recursive: true, dereference: true },
);
const artifact = join(staged, "server", "operators", "backend.mjs");
const key = Buffer.alloc(32, 7).toString("base64");
const testProfile = join(temporary, "test.json");
await writeFile(
  testProfile,
  JSON.stringify({
    ...JSON.parse(await readFile(process.env["TEST_ENV_FILE"]!, "utf8")),
    MAIL_SPOOL_PATH: capture,
  }),
  { mode: 0o600 },
);
const env = {
  ...process.env,
  TEST_ENV_FILE: testProfile,
  BLITZ_MIGRATION_TEST_AUTHORIZED: "1",
  APP_ENV: "test",
  MFA_ENCRYPTION_KEY: key,
  MAIL_TRANSPORT: "spool",
  MAIL_SPOOL_PATH: capture,
};
async function run(command: string, flags: string[] = []) {
  const child = spawn(
    process.execPath,
    [artifact, command, "--isolated-test-approved", ...flags],
    { cwd: workdir, env, stdio: ["ignore", "pipe", "pipe"] },
  );
  let output = "";
  child.stdout.on("data", (value) => (output += value));
  child.stderr.on("data", () => {});
  const code = await new Promise<number | null>((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", resolve);
  });
  assert.equal(code, 0, "Packaged private operator failed: " + command);
  return output;
}
try {
  assert.match(await run("crypto:check"), /Portable Argon2id check passed/);
  const plan = JSON.parse(await run("migrations:plan")) as {
    version: string;
    checksum: string;
  }[];
  assert.equal(plan.length, 19);
  const write = ["--allow-write", "--database=" + config.database];
  await assert.rejects(
    run("tester:provision", write),
    "Retired standalone provisioning must be unavailable in the artifact.",
  );
  await run("migrations:apply", [...write, "--backup-confirmed"]);
  const ledger = JSON.parse(await run("migrations:status")) as {
    version: string;
    checksum: string;
  }[];
  for (const file of plan)
    assert.equal(
      ledger.find((row) => row.version === file.version)?.checksum,
      file.checksum,
    );
  await run("config:check");
  await run("db:check");
  const email = "packaged-admin-" + randomHex(6) + "@example.invalid";
  const args = [
    ...write,
    "--role=internal_admin",
    "--email=" + email,
    "--name=Packaged fixture administrator",
  ];
  const created = JSON.parse(await run("admin:invite", args)) as {
    userId: string;
    invitationId: string;
  };
  const reused = JSON.parse(await run("admin:invite", args)) as {
    userId: string;
    reused: boolean;
  };
  assert.equal(reused.userId, created.userId);
  assert.equal(reused.reused, true);
  const [records] = await client.execute<RowDataPacket[]>(
    "SELECT u.status,u.password_hash,r.role FROM be_users u JOIN be_platform_roles r ON r.user_id=u.id WHERE u.id=?",
    [created.userId],
  );
  assert.equal(records[0]?.["status"], "pending");
  assert.equal(records[0]?.["role"], "internal_admin");
  assert.match(
    String(records[0]?.["password_hash"]),
    /^\$argon2id\$v=19\$m=65536,t=3,p=1\$/,
  );
  assert.equal(
    await passwordVerify(
      String(records[0]?.["password_hash"]),
      "no-hardcoded-admin-password",
    ),
    false,
  );
  const snapshot = String(records[0]?.["password_hash"]);
  assert.equal(
    execFileSync(
      "php",
      ["-r", "echo password_get_info($argv[1])['algoName'];", snapshot],
      { encoding: "utf8" },
    ),
    "argon2id",
  );
  await run("invitations:resend", [
    ...write,
    "--invitation=" + created.invitationId,
  ]);
  await run("invitations:revoke", [
    ...write,
    "--invitation=" + created.invitationId,
  ]);
  await client.execute(
    "UPDATE be_security_outbox SET available_at=? WHERE status IN ('pending','processing')",
    [Math.floor(Date.now() / 1000) + 3600],
  );
  const job = await enqueue(
    client,
    "controlled-operator@example.invalid",
    "Controlled operator delivery",
    "No production or customer mail",
    env,
  );
  await run("mail:process", write);
  const [delivered] = await client.execute<RowDataPacket[]>(
    "SELECT status,payload_cipher FROM be_security_outbox WHERE id=?",
    [job],
  );
  assert.equal(delivered[0]?.["status"], "delivered");
  assert.equal(delivered[0]?.["payload_cipher"], null);
  const captures = (await readdir(capture)).filter((name) =>
    /^[a-f0-9]{32}\.json$/.test(name),
  );
  assert.equal(captures.length, 1);
  const captured = JSON.parse(
    await readFile(join(capture, captures[0]!), "utf8"),
  ) as { to: string };
  assert.equal(captured.to, "controlled-operator@example.invalid");
  // Exercise the private cron wrapper without relying on repository source files.
  const request = join(temporary, "request.json");
  await writeFile(request, JSON.stringify({ args: ["migrations:plan"] }), {
    mode: 0o600,
  });
  const wrapper = join(staged, "server", "operators", "operator.mjs");
  const output = execFileSync(process.execPath, [wrapper], {
    cwd: workdir,
    env: {
      ...env,
      BLITZ_OPERATOR_AUTHORIZED: "1",
      BLITZ_OPERATOR_COMMAND_FILE: request,
    },
    encoding: "utf8",
  });
  assert.equal(JSON.parse(output).length, 19);
  console.log(
    "PASS: artifact-only migration plan/status/rerun, native invitation creation/idempotency/resend/revoke and controlled queue delivery from an unrelated working directory; all writes confined to isolated DB.",
  );
} finally {
  client.release();
  await db.close();
  for (const name of await readdir(capture)) {
    assert.match(name, /^[a-f0-9]{32}\.json$/);
    await unlink(join(capture, name));
  }
  await rmdir(capture);
  await rmdir(workdir);
  assert.equal(
    relative(await realpath(temporary), await realpath(staged)),
    "runtime",
  );
  await rm(staged, { recursive: true, force: true });
  for (const name of await readdir(temporary)) {
    assert.ok(
      ["request.json", "test.json", "tester-definition.json"].includes(name) ||
        /^[a-f0-9]{32}\.json$/.test(name),
    );
    await unlink(join(temporary, name));
  }
  await rmdir(temporary);
}
