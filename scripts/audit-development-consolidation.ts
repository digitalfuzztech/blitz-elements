import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createConnection, type RowDataPacket } from "mysql2/promise";
import { configuration } from "../src/backend/config.ts";
import { testConfiguration } from "./migration-test-config.ts";
import { migrationPlan } from "../src/backend/migrations.ts";
import { phase3Enabled } from "../src/backend/purchase-onboarding.ts";
import { approvedRecipients } from "../src/backend/phase3-mail-policy.ts";
import { open, seal, digest } from "../src/backend/crypto.ts";

async function main() {
  if (
    process.platform !== "win32" ||
    !process.argv.includes("--read-only-approved")
  )
    throw Error("Explicit Windows local read-only approval required.");
  const root = join(process.env["LOCALAPPDATA"]!, "BlitzElements");
  const names = [
    "native/owner.json",
    "phase3/development.json",
    "phase3/smtp-manual.json",
  ];
  const profiles = names.map((name) => ({
    name,
    path: join(root, name),
    env: JSON.parse(
      readFileSync(join(root, name), "utf8").replace(/^\uFEFF/, ""),
    ) as Record<string, string>,
  }));
  const recipient = approvedRecipients(profiles[2]!.env);
  if (recipient.length !== 1)
    throw Error(
      "One approved private subscriber address required for comparison.",
    );
  const migrationFiles = await migrationPlan();
  const reports: Record<string, unknown>[] = [];
  const privateRows: {
    database: string;
    users: RowDataPacket[];
    businesses: RowDataPacket[];
    identity: RowDataPacket[];
    plans: RowDataPacket[];
    allUsers: RowDataPacket[];
    allBusinesses: RowDataPacket[];
    allIdentifiers: RowDataPacket[];
    memberships: RowDataPacket[];
    referencedPlans: RowDataPacket[];
  }[] = [];
  for (const profile of profiles) {
    const env = profile.env;
    if (
      env["DB_HOST"] !== "127.0.0.1" ||
      env["DB_PORT"] !== "3306" ||
      !["blitz-new-dev-testing", "blitz_phase3_test"].includes(
        env["DB_NAME"] ?? "",
      )
    )
      throw Error("Unapproved development target.");
    process.env["BLITZ_PHASE3_TEST_AUTHORIZED"] = "1";
    const config =
      env["DB_NAME"] === "blitz_phase3_test"
        ? testConfiguration(profile.path)
        : configuration(env);
    const c = await createConnection({
      ...config.connection,
      dateStrings: true,
      supportBigNumbers: true,
      bigNumberStrings: true,
      multipleStatements: false,
    });
    try {
      await c.query("SET SESSION TRANSACTION READ ONLY");
      await c.query("START TRANSACTION READ ONLY");
      const q = async (sql: string, args: (string | number)[] = []) => {
        const [r] = await c.execute<RowDataPacket[]>(sql, args);
        return r;
      };
      const [server] = await q(
        "SELECT DATABASE() AS db,VERSION() AS version,@@basedir AS base,@@datadir AS data,@@port AS port",
      );
      const normal = (value: unknown) =>
        String(value).replaceAll("\\", "/").replace(/\/$/, "").toLowerCase();
      if (
        server?.["db"] !== config.database ||
        server["version"] !== "10.4.32-MariaDB" ||
        Number(server["port"]) !== 3306 ||
        normal(server["base"]) !== "c:/xampp/mysql" ||
        normal(server["data"]) !== "c:/xampp/mysql/data"
      )
        throw Error("Local XAMPP database identity mismatch.");
      const tables = await q(
        "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME",
      );
      const has = (name: string) =>
        tables.some((t) => t["TABLE_NAME"] === name);
      const ledger = await q(
        "SELECT version,checksum,completed_steps,completed_at FROM be_schema_migrations ORDER BY version",
      );
      const migrations = migrationFiles.map((file) => {
        const entry = ledger.find((row) => row["version"] === file.version);
        return {
          version: file.version,
          state: !entry
            ? "pending"
            : entry["checksum"] === file.checksum &&
                entry["completed_at"] &&
                Number(entry["completed_steps"]) === file.statements.length
              ? "verified"
              : "CONFLICT_OR_PARTIAL",
        };
      });
      const users = await q(
        "SELECT u.*,c.verified_at AS contact_verified_at,c.email AS contact_email FROM be_users u LEFT JOIN be_contacts c ON c.user_id=u.id WHERE LOWER(u.email)=? OR LOWER(c.email)=?",
        [recipient[0]!, recipient[0]!],
      );
      const subscriber = [];
      for (const user of users) {
        const id = String(user["id"]);
        const identifiers = await q(
          "SELECT kind,status FROM be_login_identifiers WHERE user_id=?",
          [id],
        );
        const roles = await q(
          "SELECT role,enabled FROM be_platform_roles WHERE user_id=?",
          [id],
        );
        const memberships = await q(
          "SELECT role,status,business_id FROM be_memberships WHERE user_id=?",
          [id],
        );
        const devices = await q(
          "SELECT COUNT(*) AS records,SUM(revoked_at IS NULL) AS unrevoked FROM be_trusted_devices WHERE user_id=?",
          [id],
        );
        const sessions = await q(
          "SELECT COUNT(*) AS records,SUM(revoked_at IS NULL) AS unrevoked FROM be_auth_sessions WHERE user_id=?",
          [id],
        );
        const mfa = await q(
          "SELECT secret_cipher,verified_at FROM be_mfa WHERE user_id=?",
          [id],
        );
        let sourceMfaDecryptable = false,
          primaryKeyDecryptsSourceMfa = false;
        let existingPrimaryKeyReencryptionCompatible = false;
        if (mfa[0]?.["secret_cipher"]) {
          try {
            await open(
              String(mfa[0]["secret_cipher"]),
              env["MFA_ENCRYPTION_KEY"] ?? "",
            );
            sourceMfaDecryptable = true;
          } catch {
            /* Only the compatibility boolean is reported. */
          }
          try {
            await open(
              String(mfa[0]["secret_cipher"]),
              profiles[0]!.env["MFA_ENCRYPTION_KEY"] ?? "",
            );
            primaryKeyDecryptsSourceMfa = true;
          } catch {
            /* Do not expose ciphertext, keys or plaintext. */
          }
          try {
            const secret = await open(
              String(mfa[0]["secret_cipher"]),
              env["MFA_ENCRYPTION_KEY"] ?? "",
            );
            const candidate = await seal(
              secret,
              profiles[0]!.env["MFA_ENCRYPTION_KEY"] ?? "",
            );
            existingPrimaryKeyReencryptionCompatible =
              (await open(
                candidate,
                profiles[0]!.env["MFA_ENCRYPTION_KEY"] ?? "",
              )) === secret;
          } catch {
            /* No secret or candidate ciphertext is written or reported. */
          }
        }
        const onboarding = has("be_purchase_onboarding")
          ? await q(
              "SELECT password_set_at IS NOT NULL AS permanent_password,credential_used_at IS NOT NULL AS temporary_consumed,credential_hash='!consumed' AS temporary_destroyed,completed_at IS NOT NULL AS completed,business_id,order_id FROM be_purchase_onboarding WHERE user_id=?",
              [id],
            )
          : [];
        const orders = await q(
          "SELECT o.id,o.product_code,o.plan_id,o.status,e.status AS entitlement_status,e.expires_at FROM be_orders o LEFT JOIN be_entitlements e ON e.order_id=o.id WHERE o.user_id=?",
          [id],
        );
        const checkout = has("be_mock_checkouts")
          ? await q(
              "SELECT mc.order_id,mc.customer_name,mc.country,mc.phone,mc.snapshot FROM be_mock_checkouts mc JOIN be_orders o ON o.id=mc.order_id WHERE o.user_id=?",
              [id],
            )
          : [];
        const automated = checkout.filter(
          (row) =>
            row["customer_name"] === "Authorized SMTP Acceptance" ||
            row["customer_name"] === "Development Subscriber",
        );
        const referencedPlans = await q(
          "SELECT DISTINCT p.id,p.name,p.product_code,p.amount_minor,p.currency,p.duration_days FROM be_plans p JOIN be_orders o ON o.plan_id=p.id WHERE o.user_id=?",
          [id],
        );
        const roleCounts = memberships.map((m) => ({
          role: m["role"],
          status: m["status"],
        }));
        subscriber.push({
          status: user["status"],
          emailVerified: !!user["contact_verified_at"],
          passwordFormat: String(user["password_hash"]).startsWith("$argon2id$")
            ? "argon2id"
            : "other",
          identifiers,
          platformRoles: roles,
          memberships: roleCounts,
          sessionVersion: user["session_version"],
          sessions: sessions[0],
          trustedDevices: devices[0],
          mfaEnrolled: !!mfa[0]?.["verified_at"],
          sourceMfaDecryptable,
          primaryKeyDecryptsSourceMfa,
          existingPrimaryKeyReencryptionCompatible,
          onboarding: onboarding.map((row) => ({
            permanentPassword: !!row["permanent_password"],
            temporaryConsumed: !!row["temporary_consumed"],
            temporaryDestroyed: !!row["temporary_destroyed"],
            completed: !!row["completed"],
          })),
          orders: orders.map((row) => ({
            product: row["product_code"],
            status: row["status"],
            entitlement: row["entitlement_status"],
            expires: row["expires_at"],
          })),
          automatedQaOrdersForApprovedIdentity: automated.length,
          otherOrders: checkout.length - automated.length,
          referencedDevelopmentPlans: referencedPlans.map((row) => ({
            product: row["product_code"],
            fixtureLabel: /development|test/i.test(String(row["name"])),
            amountMinor: row["amount_minor"],
            currency: row["currency"],
            days: row["duration_days"],
          })),
        });
      }
      const admins = await q(
        "SELECT r.role,u.status,EXISTS(SELECT 1 FROM be_mfa m WHERE m.user_id=u.id AND m.verified_at IS NOT NULL) AS mfa FROM be_users u JOIN be_platform_roles r ON r.user_id=u.id WHERE u.email IN ('admin@blitzelement.com','products@blitzelement.com') ORDER BY r.role",
      );
      const queue = await q(
        "SELECT status,COUNT(*) AS jobs,MAX(attempts) AS maximum_attempts,SUM(payload_cipher IS NOT NULL) AS retained_payloads FROM be_security_outbox GROUP BY status",
      );
      const limits = [];
      for (const [label, key, maximum] of [
        ["login", "central-login-account|account|" + recipient[0], 10],
        ["recovery", "central-recovery-account|account|" + recipient[0], 10],
      ] as const) {
        const [limit] = await q(
          "SELECT attempts,window_start FROM be_rate_limits WHERE bucket=?",
          [digest(key)],
        );
        limits.push({
          purpose: label,
          attempts: limit ? Number(limit["attempts"]) : 0,
          blocked:
            !!limit &&
            Number(limit["window_start"]) >=
              Math.floor(Date.now() / 1000) - 900 &&
            Number(limit["attempts"]) > maximum,
        });
      }
      const identifierRows = await q(
        "SELECT identifier,user_id FROM be_login_identifiers WHERE LOWER(identifier)=?",
        [recipient[0]!],
      );
      const businesses = await q(
        "SELECT b.id,b.name,i.namespace FROM be_businesses b JOIN be_business_identity i ON i.business_id=b.id JOIN be_memberships m ON m.business_id=b.id JOIN be_users u ON u.id=m.user_id WHERE LOWER(u.email)=?",
        [recipient[0]!],
      );
      const allPlans = await q(
        "SELECT id,product_code,name,amount_minor,currency,duration_days FROM be_plans",
      );
      const allUsers = await q("SELECT id FROM be_users");
      const allBusinesses = await q(
        "SELECT b.id,bi.namespace FROM be_businesses b LEFT JOIN be_business_identity bi ON bi.business_id=b.id",
      );
      const allIdentifiers = await q(
        "SELECT user_id,identifier FROM be_login_identifiers",
      );
      const allMemberships = await q(
        "SELECT id,user_id,business_id FROM be_memberships",
      );
      const referenced = await q(
        "SELECT DISTINCT p.id,p.product_code,p.name,p.amount_minor,p.currency,p.duration_days FROM be_plans p JOIN be_orders o ON o.plan_id=p.id JOIN be_users u ON u.id=o.user_id WHERE LOWER(u.email)=?",
        [recipient[0]!],
      );
      privateRows.push({
        database: config.database,
        users,
        businesses,
        identity: identifierRows,
        plans: allPlans,
        allUsers,
        allBusinesses,
        allIdentifiers,
        memberships: allMemberships,
        referencedPlans: referenced,
      });
      reports.push({
        profile: profile.name,
        database: config.database,
        environment: config.mode,
        origin: config.origin,
        readOnly: true,
        migrations,
        tableCount: tables.length,
        checkoutEnabled: phase3Enabled(config, env),
        mailTransport: env["MAIL_TRANSPORT"],
        smtpPasswordConfigured: !!env["MAIL_PASSWORD"],
        senderConfigured: env["MAIL_FROM"] === "registration@blitzelement.com",
        liveRecipientCount: approvedRecipients(env).length,
        managedWorkerSelected:
          env["BLITZ_PHASE3_TEST_AUTHORIZED"] === "1" &&
          !!env["BLITZ_TEST_CONFIG_FILE"],
        mfaKeyMatchesPrimary:
          env["MFA_ENCRYPTION_KEY"] === profiles[0]!.env["MFA_ENCRYPTION_KEY"],
        subscriberMatches: users.length,
        subscriber,
        administrators: admins,
        totalUsers: allUsers.length,
        totalBusinesses: allBusinesses.length,
        totalPlans: allPlans.length,
        queue,
        subscriberRateLimits: limits,
      });
      await c.rollback();
    } finally {
      await c.end();
    }
  }
  const primary = privateRows[0]!,
    source = privateRows[1]!;
  const conflicts = {
    subscriberIdCollisions: source.users.filter((s) =>
      primary.allUsers.some((t) => s["id"] === t["id"]),
    ).length,
    recipientIdentifierConflicts: primary.identity.length,
    namespaceConflicts: source.businesses.filter((s) =>
      primary.allBusinesses.some((t) => s["namespace"] === t["namespace"]),
    ).length,
    businessIdCollisions: source.businesses.filter((s) =>
      primary.allBusinesses.some((t) => String(s["id"]) === String(t["id"])),
    ).length,
    membershipIdCollisions: source.memberships
      .filter((s) =>
        source.users.some((u) => String(u["id"]) === String(s["user_id"])),
      )
      .filter((s) =>
        primary.memberships.some((t) => String(t["id"]) === String(s["id"])),
      ).length,
    referencedPlanIdCollisions: source.referencedPlans.filter((s) =>
      primary.plans.some((t) => String(t["id"]) === String(s["id"])),
    ).length,
    sourceAndPrimaryMfaKeysDiffer:
      profiles[0]!.env["MFA_ENCRYPTION_KEY"] !==
      profiles[1]!.env["MFA_ENCRYPTION_KEY"],
  };
  const report = {
    readOnly: true,
    noPrimaryWrites: true,
    profiles: reports,
    conflicts,
    warning:
      "ID/namespace collision checks use all primary identities, memberships, businesses and plans. New target IDs and an explicit source-to-target map are still required; never overwrite existing primary rows.",
  };
  const out = join(root, "consolidation");
  mkdirSync(out, { recursive: true });
  writeFileSync(
    join(out, "runtime-audit.json"),
    JSON.stringify(report, null, 2),
    { mode: 0o600 },
  );
  console.log(JSON.stringify(report, null, 2));
}
main().catch(() => {
  console.error(
    "Read-only development audit failed; credential/account details suppressed.",
  );
  process.exitCode = 1;
});
