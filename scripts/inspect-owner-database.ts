import { createConnection, type RowDataPacket } from "mysql2/promise";
import { migrationPlan } from "../src/backend/migrations.ts";
// Explicit read-only diagnostics. This command cannot apply migrations or fixtures.
if (
  process.platform !== "win32" ||
  !process.argv.includes("--owner-read-only-approved")
)
  throw Error("Explicit local read-only diagnostic approval required.");
const c = await createConnection({
  host: "127.0.0.1",
  port: 3306,
  user: "root",
  password: "",
  database: "blitz-new-dev-testing",
  multipleStatements: false,
});
try {
  await c.query("SET SESSION TRANSACTION READ ONLY");
  await c.query("START TRANSACTION READ ONLY");
  const read = async (sql: string) => {
    const [r] = await c.query<RowDataPacket[]>(sql);
    return r;
  };
  const identity = (
    await read(
      "SELECT DATABASE() AS db,CURRENT_USER() AS account,VERSION() AS version,@@basedir AS base,@@datadir AS data,@@port AS port",
    )
  )[0]!;
  const normal = (v: unknown) =>
    String(v).replaceAll("\\", "/").replace(/\/$/, "").toLowerCase();
  if (
    identity["db"] !== "blitz-new-dev-testing" ||
    identity["account"] !== "root@localhost" ||
    identity["version"] !== "10.4.32-MariaDB" ||
    Number(identity["port"]) !== 3306 ||
    normal(identity["base"]) !== "c:/xampp/mysql" ||
    normal(identity["data"]) !== "c:/xampp/mysql/data"
  )
    throw Error("Owner identity mismatch.");
  const ledger = await read(
    "SELECT version,checksum,completed_steps,completed_at FROM be_schema_migrations ORDER BY version",
  );
  const plan = await migrationPlan();
  const migrations = plan.map((f) => {
    const entry = ledger.find((r) => r["version"] === f.version);
    return {
      version: f.version,
      status: entry
        ? entry["checksum"] === f.checksum && entry["completed_at"]
          ? "verified"
          : "CONFLICT_OR_PARTIAL"
        : "pending",
    };
  });
  const admins = await read(
    "SELECT c.email,u.status,r.role,r.enabled,c.verified_at IS NOT NULL AS email_verified,EXISTS(SELECT 1 FROM be_contact_assurance ca WHERE ca.user_id=u.id AND ca.basis='local_operator') AS local_operator_assurance,EXISTS(SELECT 1 FROM be_mfa m WHERE m.user_id=u.id AND m.verified_at IS NOT NULL) AS mfa_enrolled,CASE WHEN u.password_hash LIKE '$argon2id$%' THEN 'argon2id' WHEN u.password_hash LIKE '$2%' THEN 'bcrypt' ELSE 'other' END AS password_format FROM be_users u JOIN be_contacts c ON c.user_id=u.id JOIN be_platform_roles r ON r.user_id=u.id ORDER BY c.email,r.role",
  );
  const mfa = await read(
    "SELECT COUNT(*) AS records,SUM(LENGTH(FROM_BASE64(secret_cipher))>=40) AS valid_secretbox_envelope_lengths FROM be_mfa",
  );
  const codes = await read(
    "SELECT COUNT(*) AS records,SUM(CHAR_LENGTH(code_hash)=64) AS sha256_length_records,SUM(used_at IS NULL) AS unused FROM be_recovery_codes",
  );
  const catalogue = await read(
    "SELECT product_id,visible,lifecycle FROM be_foundation_catalogue ORDER BY display_order",
  );
  const queue = await read(
    "SELECT status,COUNT(*) AS records,SUM(payload_cipher IS NOT NULL) AS retained_payloads FROM be_security_outbox GROUP BY status",
  );
  console.log(
    JSON.stringify(
      {
        database: "blitz-new-dev-testing",
        server: "10.4.32-MariaDB",
        readOnly: true,
        migrations,
        administrators: admins,
        mfaEnvelopeSummary: mfa,
        recoveryCodeSummary: codes,
        catalogue,
        queue,
        permissionDefinitionCount: (
          await read(
            "SELECT COUNT(*) AS n FROM be_platform_permission_definitions",
          )
        )[0]?.["n"],
        browserSessionTablePresent:
          (
            await read(
              "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='be_browser_sessions'",
            )
          ).length === 1,
        nativeAuthorityTablePresent:
          (
            await read(
              "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='be_auth_authority'",
            )
          ).length === 1,
        rolePermissionCounts: await read(
          "SELECT role,COUNT(*) AS permissions FROM be_platform_role_permissions GROUP BY role",
        ),
        permissionOverrides: await read(
          "SELECT c.email,o.permission,o.allowed FROM be_platform_permission_overrides o JOIN be_contacts c ON c.user_id=o.user_id ORDER BY c.email,o.permission",
        ),
      },
      null,
      2,
    ),
  );
  await c.rollback();
} finally {
  await c.end();
}
