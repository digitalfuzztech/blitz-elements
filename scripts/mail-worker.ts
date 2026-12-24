import { configuration } from "../src/backend/config.ts";
import { database } from "../src/backend/database.ts";
import { deliverOne, sendMail } from "../src/backend/mail.ts";
import { phase3MailMode } from "../src/backend/phase3-mail-policy.ts";
import type { RowDataPacket } from "mysql2/promise";
const config = configuration(),
  env = config.environment;
if (!phase3MailMode(env))
  throw Error("Invalid MAIL_TRANSPORT/SMTP configuration.");
const onlyIndex = process.argv.indexOf("--outbox-id"),
  onlyId = onlyIndex < 0 ? undefined : process.argv[onlyIndex + 1];
if (onlyIndex >= 0 && (!onlyId || !/^[a-f0-9]{32}$/.test(onlyId)))
  throw Error("Invalid outbox ID.");
const db = database(config);
let closing = false;
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    closing = true;
  });
process.once("disconnect", () => {
  closing = true;
});
const parent = process.ppid;
const watch = setInterval(() => {
  if (process.ppid !== parent) closing = true;
}, 1000);
watch.unref();
try {
  const verified = await db.connection();
  verified.release();
  console.log(
    `Mail worker ready: database=${config.database}; transport=${phase3MailMode(env)}`,
  );
  do {
    const c = await db.connection();
    try {
      for (let i = 0; i < 20 && !closing; i++) {
        if (
          !(await deliverOne(
            c,
            env,
            async (mail, id, settings = env) => {
              const [receipts] = await c.execute<RowDataPacket[]>(
                "SELECT transport,accepted_at FROM be_phase3_mail_receipts WHERE outbox_id=?",
                [id],
              );
              if (receipts[0]?.["accepted_at"]) return;
              const effective =
                settings["MAIL_TRANSPORT"] === "spool" ||
                receipts[0]?.["transport"] === "spool"
                  ? { ...settings, MAIL_TRANSPORT: "spool" }
                  : settings;
              await sendMail(mail, id, effective);
              await c.execute(
                "INSERT INTO be_phase3_mail_receipts(outbox_id,transport,accepted_at) VALUES (?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE transport=VALUES(transport),accepted_at=VALUES(accepted_at)",
                [id, effective["MAIL_TRANSPORT"] ?? "spool"],
              );
            },
            onlyId ? [onlyId] : undefined,
          ))
        )
          break;
      }
    } finally {
      c.release();
    }
    if (process.argv.includes("--once")) break;
    for (let i = 0; i < 20 && !closing; i++)
      await new Promise((r) => setTimeout(r, 100));
  } while (!closing);
} finally {
  clearInterval(watch);
  await db.close();
}
