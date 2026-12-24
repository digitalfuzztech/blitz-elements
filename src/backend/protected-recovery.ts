// Private maintenance only. This module has no HTTP route or browser caller.
import type { PoolConnection } from "mysql2/promise";
import { generateSecret } from "otplib";
import { rows, transaction, text, audit } from "./admin-common.ts";
import { randomHex, digest, seal } from "./crypto.ts";
import { ApiError } from "./http.ts";
import { enqueue } from "./mail.ts";
import { phase34Ready } from "./phase34.ts";
import type { configuration } from "./config.ts";
export async function protectedRecovery(
  c: PoolConnection,
  config: ReturnType<typeof configuration>,
  data: Record<string, unknown>,
) {
  if (!(await phase34Ready(c)))
    throw Error("Reviewed Phase 3.4 schema required.");
  const user = text(data, "userId", 30),
    operator = text(data, "operatorUserId", 30),
    reason = text(data, "justification", 1000);
  const reviewers = Array.isArray(data["reviewers"]) ? data["reviewers"] : [];
  if (
    reason.length < 30 ||
    reviewers.length !== 2 ||
    reviewers.some((v) => typeof v !== "string" || v.trim().length < 20) ||
    reviewers[0] === reviewers[1] ||
    data["independentIdentityVerified"] !== true ||
    data["contactChannelVerified"] !== true
  )
    throw new ApiError(
      403,
      "independent_review_required",
      "Two independent offline review references and verified identity/contact are required.",
    );
  if (data["password"] !== undefined || data["temporaryPassword"] !== undefined)
    throw Error("Protected recovery never accepts a replacement password.");
  return transaction(c, async () => {
    const u = (
      await rows(
        c,
        "SELECT u.id,u.email,u.status,ct.email AS contact_email,ct.verified_at FROM be_users u JOIN be_contacts ct ON ct.user_id=u.id WHERE u.id=? FOR UPDATE",
        [user],
      )
    )[0];
    const roles = await rows(
      c,
      "SELECT role FROM be_platform_roles WHERE user_id=? AND enabled=1",
      [user],
    );
    const actor = (
      await rows(
        c,
        "SELECT r.role FROM be_platform_roles r JOIN be_users u ON u.id=r.user_id WHERE r.user_id=? AND r.enabled=1 AND u.status='active'",
        [operator],
      )
    )[0];
    if (
      !u ||
      u["status"] !== "active" ||
      !roles.length ||
      roles.length > 1 ||
      !actor ||
      String(data["confirmEmail"] ?? "").toLowerCase() !==
        String(u["email"]).toLowerCase()
    )
      throw new ApiError(
        403,
        "protected_recovery_denied",
        "Protected recovery target/operator mismatch.",
      );
    if (
      !u["verified_at"] &&
      !(
        config.localDevelopment &&
        (
          await rows(
            c,
            "SELECT user_id FROM be_contact_assurance WHERE user_id=? AND basis='local_operator'",
            [user],
          )
        ).length
      )
    )
      throw new ApiError(
        403,
        "verified_contact_required",
        "Previously verified contact or exact local operator assurance required.",
      );
    const identifier = (
      await rows(
        c,
        "SELECT id FROM be_login_identifiers WHERE user_id=? AND kind='email' AND status='active'",
        [user],
      )
    )[0];
    if (!identifier) throw Error("Protected login identifier unavailable.");
    const time = Math.floor(Date.now() / 1000);
    const token = randomHex();
    await c.execute(
      "UPDATE be_users SET password_hash='!activation-required',status='pending',session_version=session_version+1 WHERE id=?",
      [user],
    );
    await c.execute(
      "UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL",
      [time, user],
    );
    await c.execute(
      "UPDATE be_trusted_devices SET revoked_at=?,revocation_reason='protected_operator_recovery' WHERE user_id=? AND revoked_at IS NULL",
      [time, user],
    );
    await c.execute(
      "UPDATE be_recovery_codes SET used_at=COALESCE(used_at,UTC_TIMESTAMP()) WHERE user_id=?",
      [user],
    );
    await c.execute(
      "UPDATE be_mfa SET secret_cipher=?,verified_at=NULL,last_step=-1 WHERE user_id=?",
      [
        await seal(generateSecret(), process.env["MFA_ENCRYPTION_KEY"] ?? ""),
        user,
      ],
    );
    await c.execute(
      "UPDATE be_identity_resets SET used_at=? WHERE user_id=? AND used_at IS NULL",
      [time, user],
    );
    await c.execute(
      "UPDATE be_tokens SET consumed_at=UTC_TIMESTAMP() WHERE user_id=? AND consumed_at IS NULL",
      [user],
    );
    await c.execute(
      "UPDATE be_identity_invitations SET revoked_at=? WHERE user_id=? AND accepted_at IS NULL AND revoked_at IS NULL",
      [time, user],
    );
    const path = "/activate-account";
    await c.execute(
      "INSERT INTO be_identity_invitations(id,user_id,identifier_id,recipient,role,issuer_id,token_hash,expires_at) VALUES (?,?,?,?,?,?,?,?)",
      [
        randomHex(16),
        user,
        identifier["id"],
        u["contact_email"],
        roles[0]!["role"],
        operator,
        digest(token),
        time + 3600,
      ],
    );
    await enqueue(
      c,
      String(u["contact_email"]),
      "Blitz Elements protected account recovery",
      `A separately authorized protected-account recovery invalidated previous credentials, sessions, trusted devices and recovery codes. Establish your own permanent password and re-enroll an authenticator: ${config.origin}${path}#token=${token}\nThis unique single-use link expires in one hour. No administrator knows your new password. Contact official support if unexpected.`,
    );
    await audit(
      c,
      { userId: operator, platformRole: actor["role"] },
      randomHex(12),
      "protected_operator_recovery",
      "user",
      user,
      reason,
      { reviewerReferences: reviewers },
      { activationRequired: true, mfaReenrollmentRequired: true },
    );
    await c.execute(
      "INSERT INTO be_security_events(id,user_id,event,result,correlation_id) VALUES (?,?,'protected_operator_recovery','success',?)",
      [randomHex(16), user, randomHex(12)],
    );
    return {
      userId: user,
      message:
        "Protected recovery queued to the previously established contact; no session or password returned.",
    };
  });
}
