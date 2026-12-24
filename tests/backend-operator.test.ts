import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

test("private operator execution requires explicit authority and an external reviewed CLI request", () => {
  const directory = mkdtempSync(join(tmpdir(), "blitz-operator-"));
  const file = join(directory, "request.json");
  const run = (authorized: boolean, target = file) =>
    spawnSync(
      process.execPath,
      ["--experimental-strip-types", "scripts/operator.mjs"],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          APP_ENV: "production",
          BLITZ_OPERATOR_AUTHORIZED: authorized ? "1" : "0",
          BLITZ_OPERATOR_COMMAND_FILE: target,
        },
      },
    );
  try {
    writeFileSync(file, JSON.stringify({ args: ["migrations:plan"] }), {
      mode: 0o600,
    });
    assert.notEqual(run(false).status, 0);
    const valid = run(true);
    assert.equal(valid.status, 0, valid.stderr);
    assert.equal(JSON.parse(valid.stdout).length, 19);
    assert.notEqual(
      run(true, resolve("package.json")).status,
      0,
      "repository file denied",
    );
    for (const args of [
      ["arbitrary-code"],
      ["migrations:plan", "unflagged"],
      ["migrations:plan", "--bad\nvalue"],
    ]) {
      writeFileSync(file, JSON.stringify({ args }));
      assert.notEqual(run(true).status, 0);
    }
  } finally {
    unlinkSync(file);
    rmdirSync(directory);
  }
});
