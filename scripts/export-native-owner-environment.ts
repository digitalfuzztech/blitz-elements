import { execFileSync } from "node:child_process";
import { mkdir, writeFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { configuration, type Environment } from "../src/backend/config.ts";
import { database } from "../src/backend/database.ts";
import { open } from "../src/backend/crypto.ts";
import type { RowDataPacket } from "mysql2/promise";
if (
  process.platform !== "win32" ||
  !process.argv.includes("--approved-local-cutover")
)
  throw Error("Approved Windows owner cutover required.");
const source = join(
  process.env["LOCALAPPDATA"]!,
  "BlitzElements",
  "foundation",
);
const directory = join(process.env["LOCALAPPDATA"]!, "BlitzElements", "native");
const destination = join(directory, "owner.json");
await mkdir(directory, { recursive: true });
execFileSync(
  "icacls.exe",
  [
    directory,
    "/inheritance:r",
    "/grant:r",
    process.env["USERDOMAIN"] + "\\" + process.env["USERNAME"] + ":(OI)(CI)F",
    "*S-1-5-18:(OI)(CI)F",
  ],
  { stdio: "ignore" },
);
try {
  await stat(destination);
  throw Error(
    "Existing native configuration preserved; review explicitly instead of overwriting.",
  );
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}
// Private PHP values travel only through a captured pipe to a private JSON file.
const bytes = execFileSync(
  "php",
  [
    "-r",
    "require 'backend/bootstrap.php'; $c=\\Blitz\\Config\\Config::load(); $v=[]; foreach(\\Blitz\\Config\\Config::environmentKeys() as $k){$v[$k]=$c->get($k);} $v['FOUNDATION_LOCAL_XAMPP']=$c->get('FOUNDATION_LOCAL_XAMPP'); echo json_encode($v,JSON_THROW_ON_ERROR);",
  ],
  {
    env: {
      ...process.env,
      BLITZ_CONFIG_FILE: join(source, "owner.php"),
      BLITZ_ENV_FILE: join(source, "backend.env"),
      BLITZ_MAIL_CONFIG_FILE: join(source, "owner-mail.php"),
      BLITZ_FOUNDATION_LOCAL: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
const values = JSON.parse(bytes.toString("utf8")) as Environment;
for (const [name, value] of Object.entries(values))
  if (value === "" && !["DB_PASSWORD"].includes(name)) delete values[name];
values["BLITZ_FOUNDATION_LOCAL"] = "1";
const config = configuration(values);
if (!config.localDevelopment || config.database !== "blitz-new-dev-testing")
  throw Error("Existing private owner boundary mismatch.");
const db = database(config),
  c = await db.connection();
let records = 0;
try {
  const [mfa] = await c.query<RowDataPacket[]>(
    "SELECT secret_cipher FROM be_mfa",
  );
  for (const row of mfa) {
    const secret = await open(
      String(row["secret_cipher"]),
      values["MFA_ENCRYPTION_KEY"] ?? "",
    );
    if (!/^[A-Z2-7]+=*$/i.test(secret))
      throw Error("Existing MFA record compatibility failed.");
    records++;
  }
} finally {
  c.release();
  await db.close();
}
await writeFile(destination, JSON.stringify(values, null, 2), {
  mode: 0o600,
  flag: "wx",
});
console.log(
  JSON.stringify(
    {
      configuration: destination,
      preservedExistingEncryptionKey: true,
      existingMfaRecordsDecryptable: records,
      mailTransport: values["MAIL_TRANSPORT"],
      smtpDeliveryVerified: false,
      automaticDevelopmentMailWorker: false,
    },
    null,
    2,
  ),
);
