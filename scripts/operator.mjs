import { readFile, realpath } from "node:fs/promises";
import { relative, isAbsolute } from "node:path";

// One-time private CLI dispatch for hosts without SSH. Never reachable over HTTP.
if (process.env.BLITZ_OPERATOR_AUTHORIZED !== "1")
  throw Error("Explicit private operator authorization required.");
const file = process.env.BLITZ_OPERATOR_COMMAND_FILE;
if (!file || !isAbsolute(file))
  throw Error("Private absolute command-file path required.");
const resolved = await realpath(file);
const inside = relative(
  await realpath(new URL("../", import.meta.url)),
  resolved,
);
if (!inside.startsWith("..") && !isAbsolute(inside))
  throw Error("Operator command files must remain outside the repository.");
const request = JSON.parse(await readFile(resolved, "utf8"));
const allowed = [
  "config:check",
  "crypto:check",
  "db:check",
  "migrations:plan",
  "migrations:status",
  "migrations:apply",
  "catalog:inspect",
  "admin:inspect",
  "admin:invite",
  "identity:invite",
  "invitations:resend",
  "invitations:revoke",
];
if (
  !request ||
  !Array.isArray(request.args) ||
  request.args.length > 20 ||
  !request.args.every(
    (v) =>
      typeof v === "string" && v.length <= 1024 && !/[\u0000-\u001f]/.test(v),
  ) ||
  !allowed.includes(request.args[0]) ||
  request.args.slice(1).some((v) => !v.startsWith("--"))
)
  throw Error("Invalid private operator request.");
// Approval/backup/database flags must be explicit in the reviewed private file.
process.argv = [
  process.execPath,
  new URL("backend.ts", import.meta.url).pathname,
  ...request.args,
];
await import("./backend.ts");
