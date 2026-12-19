import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { database } from "../src/backend/database.ts";
import type { configuration } from "../src/backend/config.ts";
import {
  randomHex,
  digest,
  open,
  seal,
  passwordVerify,
} from "../src/backend/crypto.ts";

export async function identityBrowser(
  page: Page,
  config: ReturnType<typeof configuration>,
  key: string,
) {
  const db = database(config),
    c = await db.connection();
  const email = `identity-browser-${randomHex(6)}@example.invalid`;
  const token = randomHex(),
    password = "Browser-passphrase-" + randomHex(8);
  const read = async (sql: string, values: (string | number)[] = []) => {
    const [rows] = await c.execute<RowDataPacket[]>(sql, values);
    return rows;
  };
  const responseFor = (path: string) =>
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/v1" + path &&
        response.request().method() === "POST",
    );
  try {
    const [created] = await c.execute<ResultSetHeader>(
      "INSERT INTO be_users(email,name,password_hash,status) VALUES (?,'Browser identity','not-activated','pending')",
      [email],
    );
    const user = String(created.insertId);
    await c.execute("INSERT INTO be_contacts(user_id,email) VALUES (?,?)", [
      user,
      email,
    ]);
    const [identifier] = await c.execute<ResultSetHeader>(
      "INSERT INTO be_login_identifiers(identifier,user_id,kind) VALUES (?,?,'email')",
      [email, user],
    );
    await c.execute(
      "INSERT INTO be_platform_roles(user_id,role) VALUES (?,'internal_admin')",
      [user],
    );
    await c.execute(
      "INSERT INTO be_identity_invitations(id,user_id,identifier_id,recipient,role,token_hash,expires_at) VALUES (?,?,?,?,'internal_admin',?,?)",
      [
        randomHex(16),
        user,
        identifier.insertId,
        email,
        digest(token),
        Math.floor(Date.now() / 1000) + 3600,
      ],
    );
    await page.goto(config.origin + "/activate-account#token=" + token);
    await page.getByLabel("New password", { exact: true }).fill(password);
    await page.getByLabel("Confirm password", { exact: true }).fill(password);
    let result = responseFor("/auth/activate");
    await page
      .getByRole("button", { name: "Activate account", exact: true })
      .click();
    assert.equal((await result).status(), 200);
    assert.equal(
      new URL(page.url()).hash,
      "",
      "link secrets are removed from browser location",
    );
    result = responseFor("/auth/activate");
    await page
      .getByRole("button", { name: "Activate account", exact: true })
      .click();
    assert.equal(
      (await result).status(),
      400,
      "activation token replay denied",
    );
    const ciphertext = await seal("JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP", key);
    await c.execute(
      "INSERT INTO be_mfa(user_id,secret_cipher,verified_at) VALUES (?,?,UTC_TIMESTAMP())",
      [user, ciphertext],
    );
    await page.goto(config.origin + "/forgot-password");
    await page.getByLabel("Email or Business Login ID").fill(email);
    result = responseFor("/auth/forgot-password");
    await page
      .getByRole("button", { name: "Send recovery link", exact: true })
      .click();
    assert.equal((await result).status(), 200);
    let resetToken = "";
    for (const job of await read(
      "SELECT payload_cipher FROM be_security_outbox WHERE payload_cipher IS NOT NULL ORDER BY available_at DESC,id DESC",
    )) {
      const payload = JSON.parse(
        await open(String(job["payload_cipher"]), key),
      ) as { to: string; subject: string; body: string };
      if (
        payload.to === email &&
        payload.subject === "Blitz Elements account recovery"
      )
        resetToken = new URL(payload.body).hash.slice("#token=".length);
    }
    assert.match(resetToken, /^[a-f0-9]{64}$/);
    const replacement = "Replacement-passphrase-" + randomHex(8);
    await page.goto(config.origin + "/reset-password#token=" + resetToken);
    await page.getByLabel("New password", { exact: true }).fill(replacement);
    await page
      .getByLabel("Confirm password", { exact: true })
      .fill(replacement);
    result = responseFor("/auth/reset-password");
    await page
      .getByRole("button", { name: "Update password", exact: true })
      .click();
    assert.equal((await result).status(), 200);
    result = responseFor("/auth/reset-password");
    await page
      .getByRole("button", { name: "Update password", exact: true })
      .click();
    assert.equal((await result).status(), 400, "reset token replay denied");
    assert.ok(
      await passwordVerify(
        String(
          (
            await read("SELECT password_hash FROM be_users WHERE id=?", [user])
          )[0]?.["password_hash"],
        ),
        replacement,
      ),
    );
    assert.equal(
      (
        await read("SELECT secret_cipher FROM be_mfa WHERE user_id=?", [user])
      )[0]?.["secret_cipher"],
      ciphertext,
    );
    for (const expired of [false, true]) {
      const contactToken = randomHex();
      await c.execute(
        "INSERT INTO be_tokens(user_id,kind,token_hash,expires_at) VALUES (?,'contact',?,?)",
        [
          user,
          digest(contactToken),
          new Date(Date.now() + (expired ? -60000 : 60000))
            .toISOString()
            .slice(0, 19)
            .replace("T", " "),
        ],
      );
      await page.goto(config.origin + "/verify-contact#token=" + contactToken);
      result = responseFor("/auth/verify-contact");
      await page
        .getByRole("button", { name: "Verify contact email", exact: true })
        .click();
      assert.equal((await result).status(), expired ? 400 : 200);
      if (!expired) {
        result = responseFor("/auth/verify-contact");
        await page
          .getByRole("button", { name: "Verify contact email", exact: true })
          .click();
        assert.equal(
          (await result).status(),
          400,
          "contact token replay denied",
        );
      }
    }
    console.log(
      "PASS: existing browser activation/recovery/reset/contact forms use real native APIs, encrypted queue tokens, persistent passwords, preserved MFA and replay/expiry rejection; no email sent.",
    );
  } finally {
    c.release();
    await db.close();
  }
}
