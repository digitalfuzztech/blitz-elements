import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadEnvironment } from "../src/backend/environment.mjs";
test("root dotenv has deterministic process-over-file precedence, production injection and no archived-profile fallback", () => {
  const root = mkdtempSync(join(tmpdir(), "blitz-env-"));
  try {
    writeFileSync(
      join(root, ".env"),
      "APP_ENV=development\nDB_NAME=file_database\nDB_PASSWORD=private-file-sentinel\n",
    );
    const target: Record<string, string | undefined> = {
      DB_NAME: "explicit_database",
    };
    loadEnvironment({ target, root });
    assert.equal(target.DB_NAME, "explicit_database");
    assert.equal(target.DB_PASSWORD, "private-file-sentinel");
    const production = { APP_ENV: "production", DB_NAME: "injected_database" };
    loadEnvironment({ target: production, root });
    assert.equal((production as Record<string, string>).DB_PASSWORD, undefined);
    const empty = mkdtempSync(join(tmpdir(), "blitz-empty-env-"));
    try {
      const other: Record<string, string | undefined> = {
        LOCALAPPDATA: root,
        BLITZ_NATIVE_ENV_FILE: "ignored-old-selector",
      };
      loadEnvironment({ target: other, root: empty });
      assert.equal(other.DB_NAME, undefined);
    } finally {
      rmSync(empty, { recursive: true });
    }
  } finally {
    rmSync(root, { recursive: true });
  }
});
test("test configuration replaces inherited live DB/mail secrets and never loads ordinary dotenv", () => {
  const root = mkdtempSync(join(tmpdir(), "blitz-test-env-"));
  try {
    const path = join(root, "test.json");
    writeFileSync(
      path,
      JSON.stringify({
        APP_ENV: "test",
        DB_NAME: "isolated_test",
        MAIL_TRANSPORT: "spool",
      }),
    );
    const target: Record<string, string | undefined> = {
      APP_ENV: "test",
      TEST_ENV_FILE: path,
      DB_NAME: "ordinary",
      MAIL_TRANSPORT: "smtp",
      MAIL_PASSWORD: "live-secret",
      MFA_ENCRYPTION_KEY: "live-key",
    };
    loadEnvironment({ target, root });
    assert.equal(target.DB_NAME, "isolated_test");
    assert.equal(target.MAIL_PASSWORD, undefined);
    assert.equal(target.MFA_ENCRYPTION_KEY, undefined);
    assert.equal(target.MAIL_TRANSPORT, "spool");
    writeFileSync(
      path,
      JSON.stringify({ APP_ENV: "test", MAIL_TRANSPORT: "smtp" }),
    );
    assert.throws(() =>
      loadEnvironment({
        target: { APP_ENV: "test", TEST_ENV_FILE: path },
        root,
      }),
    );
  } finally {
    rmSync(root, { recursive: true });
  }
});
test("unapproved public prefixes are rejected without publishing server settings", () => {
  for (const key of [
    "VITE_DB_PASSWORD",
    "VITE_APP_NAME",
    "PUBLIC_MFA_ENCRYPTION_KEY",
  ])
    assert.throws(() =>
      loadEnvironment({ target: { APP_ENV: "production", [key]: "private" } }),
    );
  assert.equal(
    loadEnvironment({
      target: { APP_ENV: "production", PUBLIC_SITE_URL: "https://example.com" },
    }).PUBLIC_SITE_URL,
    "https://example.com",
  );
});
