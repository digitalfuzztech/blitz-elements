import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

// Reads source only. Never loads private PHP configuration or connects to a database.
const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");
const sources = [];
async function walk(path) {
  for (const entry of await readdir(new URL(path, root), {
    withFileTypes: true,
  })) {
    const child = `${path}/${entry.name}`;
    if (entry.isDirectory()) await walk(child);
    else if (entry.name.endsWith(".php")) sources.push(child);
  }
}
await walk("backend/src");
let report =
  "# Backend migration coverage\n\nControlled local cutover: approved owner migrations 013/014 applied after full backup/restore verification. All 14 ledgers and original records verified; npm run dev now selects native Node with Windows Job Object containment. Actual owner password/MFA login remains manual. Production changes remain unapproved.\n\nGenerated from current source by `node scripts/audit-backend.mjs`. Partial implementations do not imply full method parity.\n\n## Service and support modules\n\n| PHP module | Public methods | TypeScript module or proposal | Status |\n|---|---|---|---|\n";
const implemented = {
  "Config/Config": [
    "src/backend/config.ts",
    "Partial: runtime validation; private PHP config loading intentionally not imported",
  ],
  "Database/Database": [
    "src/backend/database.ts",
    "Pooling, pinned transactions, rollback/concurrency and bounded deadlock retry verified",
  ],
  "Database/Migrator": [
    "src/backend/migrations.ts",
    "14 migrations verified on isolated MariaDB; Hostinger MySQL pending",
  ],
  "Security/SecretVault": [
    "src/backend/crypto.ts",
    "Verified deterministic PHP secretbox compatibility",
  ],
  "Security/Session": [
    "src/backend/api.server.ts + 013_node_browser_sessions.sql",
    "New persistent browser session design; one-time sign-in at cutover",
  ],
  "Services/CentralAuth": [
    "src/backend/api.server.ts + account.ts + identity.ts + crypto.ts + trusted-devices.ts",
    "Native account-security operations implemented; browser and DB suites pass listed scenarios. Full negative/expiry regression matrix still incomplete",
  ],
  "Services/Administration": [
    "src/backend/administration.ts + admin-reads.ts + admin-writes.ts + admin-common.ts",
    "Native dispatcher operations implemented; products browser reads/mutations pass, complete per-operation negative/concurrency coverage pending",
  ],
  "Services/RecoveryDelivery": [
    "src/backend/mail.ts",
    "Queue persistence, lease claiming, retry and delivery-attempt tests pass; SMTP live validation pending",
  ],
  "Services/Mail": [
    "src/backend/mail.ts",
    "SMTP implementation; live provider test pending",
  ],
  "Services/MailTemplate": [
    "src/backend/mail.ts",
    "Exact PHP HTML/text rendering comparison and controlled SMTP TLS/sender tests pass; live SMTP pending",
  ],
  "Services/TrustedDevices": [
    "src/backend/trusted-devices.ts",
    "Browser trusted login/fresh-factor containment; DB rotation, stale cookie, expiry, removal, rename, tenant denial and policy-disable tests pass",
  ],
  "Services/IdentityProvisioning": [
    "src/backend/provisioning.ts + scripts/backend.ts",
    "Administrator and central owner/member CLI invitation/idempotency/concurrent allocation tested; local operator boundary rejects isolated DB. Positive owner provisioning requires approval",
  ],
  "Services/ProductCatalog": [
    "src/backend/products.ts",
    "Catalogue keeps operational/purchasable false and plans empty; verified",
  ],
  "Services/PlanConfiguration": [
    "src/backend/products.ts publishPlan",
    "Append-only snapshots and available-plan denial tested; guarded plan:create/configure CLI implemented",
  ],
  "Services/FeatureEntitlements": [
    "src/backend/entitlements.ts",
    "Real SQL published/draft/subset/foreign-plan snapshots, full feature maps, inactive/expired grants, quota states/overlap and tenant/release denials pass",
  ],
  "Services/Payments": [
    "src/backend/payments.ts",
    "Apply/reconcile/checkout wrappers ported; replay/refund, concurrent same-order idempotency and distinct-order renewal tested. HTTP checkout remains blocked",
  ],
  "Services/Khalti": [
    "src/backend/integrations.ts",
    "Provider adapter implemented; verification negatives and disabled-provider tests pass; no live calls made",
  ],
  "Services/WhatsApp": [
    "src/backend/integrations.ts",
    "Signature validation and fail-closed webhook foundation tested; HTTP remains blocked",
  ],
  "Services/Identifiers": [
    "src/backend/identifiers.ts",
    "PHP normalization vectors and concurrent SQL namespace allocation pass",
  ],
  "Services/Platform": [
    "src/backend/platform.ts",
    "Real SQL setup allocation concurrency, settings, invitations/delivery failure, acceptance/replay, membership, ownership transfer, review/audit and tenant tests pass below unchanged public release boundary",
  ],
  "Services/TaskManager": [
    "src/backend/task-manager.ts",
    "Real SQL CRUD, comments, hierarchy/dependency concurrency, attachment storage and tenant denial pass below unchanged release boundary; MIME heuristic difference documented",
  ],
  "Services/Identity": [
    "src/backend/domain-policy.ts + api.server.ts",
    "Legacy authentication superseded by central identity; no dual authentication. Domain identity/version checks tested",
  ],
  "Services/PaymentProvider": [
    "src/backend/integrations.ts + payments.ts",
    "Typed provider contract and fail-closed selection; no live provider calls",
  ],
  "Security/Policy": [
    "src/backend/domain-policy.ts",
    "Role/grant policy port; tenant and release denial tests",
  ],
  "Security/FoundationBoundary": [
    "src/backend/api.server.ts + products.ts",
    "Preserved fail-closed unfinished product/provider and legacy setup HTTP routes",
  ],
  "Security/Destination": [
    "src/backend/api.server.ts",
    "Central role destinations preserved; frontend routing retained",
  ],
  "Http/Request": [
    "src/backend/http.ts + request-security.ts",
    "Bounded JSON, origin/CSRF, trusted-peer proxy handling tested",
  ],
  "Http/ApiError": [
    "src/backend/http.ts",
    "Sanitized JSON errors with field validation; negative transport tests",
  ],
  "Http/CentralApplication": [
    "src/backend/api.server.ts",
    "Native central dispatch; real development/Node22 browser tests",
  ],
  "Http/AdministrationApplication": [
    "src/backend/administration.ts + admin-reads.ts + admin-writes.ts",
    "Native permission-gated dispatch; products browser read/mutation tests and internal role denials",
  ],
  "Http/Application": [
    "src/server.ts + src/backend/api.server.ts",
    "Native API before SSR; unreachable legacy product routes remain blocked",
  ],
};
for (const path of sources.sort()) {
  const source = await read(path);
  const methods = [
    ...source.matchAll(/public\s+(?:static\s+)?function\s+(\w+)/g),
  ].map((m) => m[1]);
  const port =
    implemented[path.slice("backend/src/".length).replace(".php", "")];
  report += `| ${path} | ${methods.join(", ")} | ${port?.[0] ?? `Proposed: src/backend/${path.slice("backend/src/".length).replace(".php", ".server.ts")}`} | ${port?.[1] ?? "Pending"} |\n`;
}
report += `
## Native endpoint milestone

| Method/path (under /api/v1) | Implementation | Verification |
|---|---|---|
| GET /auth/session | api.server.ts, browser/session SQL | Development and Node 22 artifact browser pass |
| POST /auth/login | api.server.ts + crypto.ts | PHP hash, form submission and MFA stage pass |
| POST /auth/staff-login | Same central handler | Alias implemented; separate test pending |
| POST /auth/logout | Token rotation + central revocation | Browser pass |
| POST /auth/mfa/enroll, /auth/mfa/verify | secretbox + otplib + locked step/recovery rows | Enrollment/challenge/QR/10 codes/replay denial pass |
| GET /account/context, /auth/context, /account/verify/:role | Live scope and role checks | Wrong role denied; active context pass |
| POST /account/reauthenticate | Password + locked single-use factor + rotation | Node 22 browser pass |
| POST /account/sessions/revoke | Recent-factor check + user-scoped update | Revoke others browser pass |
| POST /auth/activate | identity.ts invitation transaction | Isolated activation/single-use pass |
| POST /auth/forgot-password | identity.ts + encrypted outbox | Isolated token/queue persistence pass |
| POST /auth/reset-password, /auth/verify-contact | identity.ts | Real browser forms, encrypted recovery queue, persistence, replay/expiry and preserved MFA pass |
| GET /account/security | User-scoped queries | Existing account-security page and trusted-device inventory browser pass |
| GET /administration/bootstrap | administration.ts live permissions | Internal admin pass |
| GET /administration/internal/overview, /administration/profile | administration.ts | Existing internal dashboard/profile/notifications/activities browser views pass |
| GET /administration/catalogue | products_admin + permission gate | Products browser positive and internal admin denial pass |
| POST /account/password, /account/mfa/reset, /account/recovery-codes | account.ts | SQL persistence/revocation and fresh-factor containment pass |
| POST /account/trusted-devices, /auth/logout-forget | trusted-devices.ts | Rotation/expiry/removal/policy DB tests; browser trusted login pass |
| POST /account/email-verification | account.ts + encrypted outbox | Implemented; complete browser delivery flow pending |
| GET/POST /administration/* | admin-reads.ts + admin-writes.ts | Statistics/subscriber and business detail/status/session writes, invitations/catalogue/profile/notifications/audit browser scenarios pass; exhaustive per-operation negative/concurrency matrix pending |
| Product/payment/provider endpoints | Explicit fail-closed release boundary | Product denial browser pass |
| Unknown routes | JSON 404 | No temporary success or migration placeholder |

`;
report +=
  "\n## HTTP dispatch source\n\n`Application.run()` invokes FoundationBoundary then CentralApplication, not Application.route(). The latter inventories legacy routes but does not dispatch production requests.\n";
for (const path of [
  "backend/src/Http/CentralApplication.php",
  "backend/src/Http/AdministrationApplication.php",
  "backend/src/Http/Application.php",
  "backend/src/Security/FoundationBoundary.php",
]) {
  report += `\n### ${path}\n\nLiteral paths and dynamic dispatch patterns, in source order:\n\n`;
  for (const line of (await read(path))
    .split("\n")
    .filter((l) => /'=>\[|preg_match|administration\/|path ===/.test(l)))
    report += `    ${line.trim()}\n`;
}
report +=
  "\n## SQL schema inventory and immutable checksums\n\nChecksums cover raw bytes, matching PHP hash_file. Original 001–012 files are unchanged; 013 persists browser state and 014 snapshots native authority. Isolated MariaDB verification covers 63 declared tables/columns, 114 indexes, 98 foreign-key relationships, 26 CHECK expressions, trigger presence and seeded roles. Hostinger MySQL execution remains pending.\n";
for (const name of (await readdir(new URL("backend/migrations/", root)))
  .filter((n) => n.endsWith(".sql"))
  .sort()) {
  const raw = await readFile(new URL(`backend/migrations/${name}`, root));
  report += `\n### ${name}\n\nSHA-256: \`${createHash("sha256").update(raw).digest("hex")}\`\n\n`;
  for (const line of raw
    .toString("utf8")
    .split("\n")
    .filter((l) =>
      /CREATE TABLE|CREATE TRIGGER|CONSTRAINT|FOREIGN KEY|UNIQUE|KEY |CHECK\s*\(/i.test(
        l,
      ),
    ))
    report += `    ${line.trim()}\n`;
}
await writeFile(new URL("docs/backend-migration-coverage.md", root), report);
const verificationFile = new URL(
  "docs/backend-migration-verification.md",
  root,
);
const verification = await readFile(verificationFile, "utf8");
const marker =
  "Manifest of tracked modifications and untracked non-ignored files follows.";
if (verification.includes(marker)) {
  const files = [
    ...new Set(
      [
        ...execFileSync("git", ["diff", "--name-only"], {
          encoding: "utf8",
        }).split(/\r?\n/),
        ...execFileSync("git", ["ls-files", "--others", "--exclude-standard"], {
          encoding: "utf8",
        }).split(/\r?\n/),
      ].filter(Boolean),
    ),
  ].sort();
  await writeFile(
    verificationFile,
    verification.split(marker)[0] +
      marker +
      "\n\n" +
      files.map((file) => "- " + file).join("\n") +
      "\n",
  );
}
console.log(
  `Inventoried ${sources.length} PHP modules and migration schema declarations without database access.`,
);
