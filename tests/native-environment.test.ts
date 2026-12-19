import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  unlinkSync,
  rmdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
test("native private environment isolates production/tests, preserves explicit values and rejects public secret prefixes", () => {
  const root = mkdtempSync(join(tmpdir(), "blitz-native-env-"));
  const platform = join(root, "BlitzElements"),
    native = join(platform, "native");
  mkdirSync(platform);
  mkdirSync(native);
  const file = join(native, "owner.json");
  writeFileSync(
    file,
    JSON.stringify({ BLITZ_ENV_TEST_SENTINEL: "private-fixture" }),
  );
  const run = (overrides: Record<string, string>) =>
    spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        "import {loadNativeEnvironment} from './scripts/native-environment.mjs';loadNativeEnvironment();console.log(process.env.BLITZ_ENV_TEST_SENTINEL??'absent');",
      ],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          LOCALAPPDATA: root,
          APP_ENV: "development",
          BLITZ_TEST_CONFIG_FILE: "",
          BLITZ_NATIVE_ENV_FILE: "",
          ...overrides,
        },
      },
    );
  try {
    const explicit = run({ BLITZ_NATIVE_ENV_FILE: file });
    assert.equal(explicit.status, 0, explicit.stderr);
    assert.equal(explicit.stdout.trim(), "private-fixture");
    assert.equal(
      run({
        BLITZ_NATIVE_ENV_FILE: file,
        BLITZ_ENV_TEST_SENTINEL: "explicit-fixture",
      }).stdout.trim(),
      "explicit-fixture",
    );
    assert.equal(
      run({
        BLITZ_NATIVE_ENV_FILE: file,
        BLITZ_TEST_CONFIG_FILE: "isolated-fixture",
      }).stdout.trim(),
      "absent",
    );
    assert.notEqual(
      run({ BLITZ_NATIVE_ENV_FILE: resolve("package.json") }).status,
      0,
    );
    writeFileSync(
      file,
      JSON.stringify({ VITE_MFA_ENCRYPTION_KEY: "forbidden-fixture" }),
    );
    assert.notEqual(run({ BLITZ_NATIVE_ENV_FILE: file }).status, 0);
    // No explicit selection: production must not inspect the Windows owner fallback.
    const prodEnv = {
      ...process.env,
      LOCALAPPDATA: root,
      APP_ENV: "production",
    };
    delete prodEnv["BLITZ_NATIVE_ENV_FILE"];
    delete prodEnv["BLITZ_TEST_CONFIG_FILE"];
    const production = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        "import {loadNativeEnvironment} from './scripts/native-environment.mjs';loadNativeEnvironment();",
      ],
      { env: prodEnv, encoding: "utf8" },
    );
    assert.equal(production.status, 0, production.stderr);
  } finally {
    unlinkSync(file);
    rmdirSync(native);
    rmdirSync(platform);
    rmdirSync(root);
  }
});
