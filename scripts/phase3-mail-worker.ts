import { readFileSync } from "node:fs";
import { testConfiguration } from "./migration-test-config.ts";
import { configuration } from "../src/backend/config.ts";
import {
  primaryDevelopmentAuthorized,
  phase3FixtureDatabases,
} from "../src/backend/development-policy.ts";
import { database } from "../src/backend/database.ts";
import { deliverOne, sendMail } from "../src/backend/mail.ts";
import { open } from "../src/backend/crypto.ts";
import {
  phase3MailMode,
  phase3RecipientAllowed,
  scopedDevelopmentMail,
} from "../src/backend/phase3-mail-policy.ts";
import type { RowDataPacket } from "mysql2/promise";

const path = process.env["BLITZ_TEST_CONFIG_FILE"];
if (path) {
  let profile: Record<string, string>;
  try {
    profile = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw Error("Invalid private mail profile.");
  }
  for (const [key, value] of Object.entries(profile)) {
    if (process.env[key] !== undefined && process.env[key] !== value)
      throw Error("Mail profile conflicts with inherited configuration.");
    process.env[key] = value;
  }
}
const config = path ? testConfiguration(path) : configuration();
if (
  (!phase3FixtureDatabases.includes(config.database) &&
    !(config.localXampp && primaryDevelopmentAuthorized())) ||
  !phase3MailMode()
)
  throw Error("Phase 3 delivery configuration incomplete.");
const db = database(config);
// Same guarded connection as the application, before announcing worker readiness.
const verified = await db.connection();
try {
  const [identity] = await verified.query<RowDataPacket[]>(
    "SELECT DATABASE() AS db",
  );
  if (identity[0]?.["db"] !== config.database)
    throw Error("Mail database mismatch.");
} finally {
  verified.release();
}
console.log(
  `Mail worker ready: database=${config.database}; transport=${phase3MailMode()}`,
);
const selection = process.argv.indexOf("--outbox-id");
const onlyId = selection >= 0 ? process.argv[selection + 1] : undefined;
if (selection >= 0 && (!onlyId || !/^[a-f0-9]{32}$/.test(onlyId)))
  throw Error("Invalid private outbox selection.");
let closing = false;
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    closing = true;
  });
try {
  do {
    const c = await db.connection();
    try {
      await c.execute(
        "UPDATE be_security_outbox SET status='expired',payload_cipher=NULL WHERE expires_at<=UNIX_TIMESTAMP() AND status IN ('pending','processing')",
      );
      const [jobs] = await c.execute<RowDataPacket[]>(
        "SELECT q.id,q.payload_cipher,r.transport FROM be_security_outbox q LEFT JOIN be_phase3_mail_receipts r ON r.outbox_id=q.id WHERE q.status IN ('pending','processing') AND q.available_at<=UNIX_TIMESTAMP() AND q.expires_at>UNIX_TIMESTAMP()" +
          (phase3MailMode() === "smtp"
            ? scopedDevelopmentMail()
              ? " AND r.transport IN ('smtp','spool')"
              : " AND r.transport='smtp'"
            : " AND (r.transport='spool' OR r.transport IS NULL)") +
          (onlyId ? " AND q.id=?" : "") +
          " ORDER BY q.available_at LIMIT 100",
        onlyId ? [onlyId] : [],
      );
      const eligible: string[] = [];
      for (const job of jobs) {
        try {
          const payload = JSON.parse(
            await open(
              String(job["payload_cipher"]),
              process.env["MFA_ENCRYPTION_KEY"] ?? "",
            ),
          );
          if (
            typeof payload.to === "string" &&
            (phase3RecipientAllowed(payload.to) ||
              (scopedDevelopmentMail() && job["transport"] === "spool"))
          )
            eligible.push(String(job["id"]));
        } catch {
          /* Unreadable payloads remain unavailable; no secrets are logged. */
        }
      }
      for (let index = 0; index < 20 && !closing; index++) {
        if (
          !(await deliverOne(
            c,
            process.env,
            async (mail, id, env) => {
              const [receipts] = await c.execute<RowDataPacket[]>(
                "SELECT accepted_at,transport FROM be_phase3_mail_receipts WHERE outbox_id=?",
                [id],
              );
              if (receipts[0]?.["accepted_at"]) return;
              const deliveryEnv =
                scopedDevelopmentMail() &&
                receipts[0]?.["transport"] === "spool"
                  ? { ...env, MAIL_TRANSPORT: "spool" }
                  : env;
              await sendMail(mail, id, deliveryEnv);
              await c.execute(
                "INSERT INTO be_phase3_mail_receipts(outbox_id,transport,accepted_at) VALUES (?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE transport=VALUES(transport),accepted_at=VALUES(accepted_at)",
                [id, phase3MailMode(deliveryEnv)],
              );
            },
            eligible,
          ))
        )
          break;
      }
    } finally {
      c.release();
    }
    if (process.argv.includes("--once")) break;
    for (let i = 0; i < 20 && !closing; i++)
      await new Promise((resolve) => setTimeout(resolve, 100));
  } while (!closing);
} finally {
  await db.close();
}
