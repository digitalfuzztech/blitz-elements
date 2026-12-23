// Private terminal operator only. Never import from an application route.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";
import { loadNativeEnvironment } from "./native-environment.mjs";

loadNativeEnvironment();
assert.ok(["development", "test"].includes(process.env["APP_ENV"] ?? ""));
const directory = realpathSync(process.env["MAIL_SPOOL_PATH"] ?? "");
const inside = relative(realpathSync(process.cwd()), directory);
assert.ok(inside.startsWith("..") || isAbsolute(inside));
const selected = process.argv.find((v) => v.startsWith("--read="))?.slice(7);
if (selected) {
  assert.match(selected, /^[a-f0-9]{32}\.json$/);
  const path = realpathSync(join(directory, selected));
  assert.equal(relative(directory, path), selected);
  assert.ok(statSync(path).size <= 2_000_000);
  const mail = JSON.parse(readFileSync(path, "utf8"));
  console.log(
    JSON.stringify(
      { to: mail.to, subject: mail.subject, body: mail.body },
      null,
      2,
    ),
  );
} else {
  console.log(
    "Private captures; use --read=FILE.json locally. Contents may contain credentials; never share output.",
  );
  for (const name of readdirSync(directory).filter((v) =>
    /^[a-f0-9]{32}\.json$/.test(v),
  )) {
    const path = realpathSync(join(directory, name));
    assert.equal(relative(directory, path), name);
    console.log(name + " " + statSync(path).mtime.toISOString());
  }
}
