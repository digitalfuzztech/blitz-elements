import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { ApiError } from "./http.ts";
import {
  passwordHash,
  passwordVerify,
  digest,
  randomHex,
  seal,
} from "./crypto.ts";
import { generateSecret } from "otplib";
import { enqueue } from "./mail.ts";
import { centralPassword } from "./validation.ts";
import { rateLimit } from "./rate-limits.ts";
export async function accountAction(
  c: PoolConnection,
  path: string,
  data: Record<string, unknown>,
  r: RowDataPacket,
  origin: string,
  event: (name: string, user: string) => Promise<unknown>,
) {
  const time = Math.floor(Date.now() / 1000);
  if (
    !r["mfa_at"] ||
    time - Number(r["mfa_at"]) > 300 ||
    time - Number(r["reauth_at"]) > 300
  )
    throw new ApiError(
      403,
      "reauthentication_required",
      "Confirm your password and second factor again.",
    );
  const user = String(r["user_id"]);
  const notify = (body: string) =>
    enqueue(c, String(r["email"]), "Blitz Elements account security", body);
  if (path === "/account/password") {
    const password = centralPassword(data);
    const [rows] = await c.execute<RowDataPacket[]>(
      "SELECT password_hash FROM be_users WHERE id=?",
      [user],
    );
    if (
      !(await passwordVerify(
        String(rows[0]?.["password_hash"] ?? ""),
        data["currentPassword"],
      ))
    )
      throw new ApiError(
        401,
        "invalid_credentials",
        "Unable to sign in with these credentials.",
      );
    const hash = await passwordHash(password);
    await c.beginTransaction();
    try {
      await c.execute(
        "UPDATE be_users SET password_hash=?,session_version=session_version+1 WHERE id=?",
        [hash, user],
      );
      await c.execute(
        "UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL",
        [time, user],
      );
      await notify("Your password was changed.");
      await event("password_changed", user);
      await c.commit();
    } catch (e) {
      await c.rollback();
      throw e;
    }
    return { message: "Password changed. Sign in again." };
  }
  if (path === "/account/recovery-codes") {
    const codes = Array.from({ length: 10 }, () => randomHex(12));
    await c.beginTransaction();
    try {
      await c.execute("SELECT id FROM be_users WHERE id=? FOR UPDATE", [user]);
      await c.execute(
        "UPDATE be_recovery_codes SET used_at=UTC_TIMESTAMP() WHERE user_id=? AND used_at IS NULL",
        [user],
      );
      for (const code of codes)
        await c.execute(
          "INSERT INTO be_recovery_codes(user_id,code_hash) VALUES (?,?)",
          [user, digest(code)],
        );
      await notify("Recovery codes regenerated.");
      await event("recovery_codes_regenerated", user);
      await c.commit();
    } catch (e) {
      await c.rollback();
      throw e;
    }
    return { recoveryCodes: codes };
  }
  if (path === "/account/mfa/reset") {
    const secret = await seal(
      generateSecret(),
      process.env["MFA_ENCRYPTION_KEY"] ?? "",
    );
    await c.beginTransaction();
    try {
      await c.execute("SELECT id FROM be_users WHERE id=? FOR UPDATE", [user]);
      await c.execute(
        "UPDATE be_mfa SET secret_cipher=?,verified_at=NULL,last_step=-1 WHERE user_id=?",
        [secret, user],
      );
      await c.execute(
        "UPDATE be_recovery_codes SET used_at=UTC_TIMESTAMP() WHERE user_id=? AND used_at IS NULL",
        [user],
      );
      await c.execute(
        "UPDATE be_users SET session_version=session_version+1 WHERE id=?",
        [user],
      );
      await c.execute(
        "UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL",
        [time, user],
      );
      await event("mfa_reset", user);
      await notify(
        "Your authenticator was reset using recent password and two-factor authentication. All sessions were revoked. Sign in to enroll a new authenticator.",
      );
      await c.commit();
    } catch (e) {
      await c.rollback();
      throw e;
    }
    return { message: "Authenticator reset. Sign in and enroll again." };
  }
  await rateLimit(c, "central-contact-verification-account|account|" + user);
  if (
    process.env["MAIL_TRANSPORT"] !== "smtp" ||
    process.env["MAIL_SENDER_CONFIRMED"] !== "1"
  )
    throw new ApiError(
      503,
      "smtp_required",
      "Real mailbox verification requires configured, approved SMTP delivery. Local capture does not prove mailbox ownership.",
    );
  const token = randomHex();
  await c.beginTransaction();
  try {
    await c.execute(
      "UPDATE be_tokens SET consumed_at=UTC_TIMESTAMP() WHERE user_id=? AND kind='contact' AND consumed_at IS NULL",
      [user],
    );
    await c.execute(
      "INSERT INTO be_tokens(user_id,kind,token_hash,expires_at) VALUES (?,'contact',?,?)",
      [
        user,
        digest(token),
        new Date((time + 1800) * 1000)
          .toISOString()
          .slice(0, 19)
          .replace("T", " "),
      ],
    );
    await enqueue(
      c,
      String(r["email"]),
      "Blitz Elements contact verification",
      origin + "/verify-contact#token=" + token,
    );
    await c.commit();
  } catch (e) {
    await c.rollback();
    throw e;
  }
  return { message: "Contact verification email queued." };
}
