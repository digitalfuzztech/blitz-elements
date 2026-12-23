import { readFileSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";
import { join } from "node:path";
import { testConfiguration } from "./migration-test-config.ts";
import { database } from "../src/backend/database.ts";
const path = join(
  process.env["LOCALAPPDATA"]!,
  "BlitzElements/phase3/development.json",
);
const env = JSON.parse(readFileSync(path, "utf8"));
const existingMailboxConfiguration = [
  join(process.cwd(), ".env"),
  join(process.env["LOCALAPPDATA"]!, "BlitzElements/native/owner.json"),
].map((file) => {
  if (!existsSync(file)) return { file, exists: false };
  try {
    const source = readFileSync(file, "utf8");
    const values = file.endsWith(".json")
      ? JSON.parse(source)
      : parseEnv(source);
    return {
      file,
      exists: true,
      matchingMailbox:
        values.MAIL_HOST === "smtp.hostinger.com" &&
        values.MAIL_USERNAME === "products@blitzelement.com",
      mailPasswordPresent: !!values.MAIL_PASSWORD,
    };
  } catch {
    return { file, exists: true, readable: false };
  }
});
process.env["BLITZ_PHASE3_TEST_AUTHORIZED"] = "1";
const config = testConfiguration(path);
const db = database(config),
  c = await db.connection();
try {
  const [identity] = await c.query(
    "SELECT DATABASE() AS selected_database, VERSION() AS version",
  );
  const [queue] = await c.query(
    "SELECT status,COUNT(*) AS jobs,MAX(attempts) AS maximum_attempts FROM be_security_outbox GROUP BY status",
  );
  const [attempts] = await c.query(
    "SELECT outcome,COUNT(*) AS attempts FROM be_mail_attempts GROUP BY outcome",
  );
  console.log(
    JSON.stringify({
      profile: path,
      transport: env.MAIL_TRANSPORT,
      smtpPasswordPresent: !!env.MAIL_PASSWORD,
      smtpHostConfigured: env.MAIL_HOST === "smtp.hostinger.com",
      existingMailboxConfiguration,
      identity,
      queue,
      attempts,
    }),
  );
} finally {
  c.release();
  await db.close();
}
