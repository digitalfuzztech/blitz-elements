import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { generateSecret } from "otplib";
import { ApiError } from "./http.ts";
import {
  rows,
  transaction,
  permit,
  text,
  audit,
  type Actor,
} from "./admin-common.ts";
import { randomHex, digest, passwordHash, seal } from "./crypto.ts";
import { enqueue } from "./mail.ts";
import { contactEmail } from "./validation.ts";
import { onboardingPassword } from "./purchase-onboarding.ts";
import type { configuration } from "./config.ts";

import { setupToken, setupIdentity, setupMatches } from "./setup-token.ts";

type Config = ReturnType<typeof configuration>;
type Session = RowDataPacket & { role?: string };
const now = () => Math.floor(Date.now() / 1000);
const one = async (
  c: PoolConnection,
  sql: string,
  args: (string | number | null)[] = [],
) => (await rows(c, sql, args))[0];
const unavailable = () =>
  new ApiError(
    403,
    "recovery_unavailable",
    "This recovery operation is not permitted.",
  );
export async function phase34Ready(c: PoolConnection) {
  return !!(await one(
    c,
    "SELECT completed_at FROM be_schema_migrations WHERE version='017_assisted_recovery_and_product_testing.sql' AND completed_at IS NOT NULL",
  ));
}
export function freshRecoveryAssurance(s: Session) {
  if (
    !s["mfa_at"] ||
    !s["reauth_at"] ||
    !s["explicit_reauth_at"] ||
    now() - Number(s["explicit_reauth_at"]) > 300 ||
    now() - Number(s["mfa_at"]) > 300 ||
    now() - Number(s["reauth_at"]) > 300 ||
    s["assurance"] === "trusted_device"
  )
    throw new ApiError(
      403,
      "reauthentication_required",
      "Confirm your password and a fresh authenticator code in account security.",
    );
}
export function identityVerification(data: Record<string, unknown>) {
  const allowed = [
    "known_phone",
    "live_video",
    "business_records",
    "legal_documents",
    "prior_verified_support",
  ];
  const methods = Array.isArray(data["methods"])
    ? [...new Set(data["methods"])]
    : [];
  if (
    methods.length < 2 ||
    methods.some((m) => typeof m !== "string" || !allowed.includes(m))
  )
    throw new ApiError(
      422,
      "verification_required",
      "Record at least two independent identity checks; email possession alone is insufficient.",
    );
  const note = text(data, "verificationNote", 1000);
  if (note.length < 20)
    throw new ApiError(
      422,
      "verification_required",
      "Record an evidence reference and the verification outcome, without storing secret documents.",
    );
  return { methods, note };
}
export class Phase34 {
  private c: PoolConnection;
  private config: Config;
  constructor(c: PoolConnection, config: Config) {
    this.c = c;
    this.config = config;
  }
  async requireReady() {
    if (!(await phase34Ready(this.c)))
      throw new ApiError(404, "not_found", "This feature is not enabled.");
  }
  private async protectedIdentity(user: string) {
    return !!(await one(
      this.c,
      "SELECT user_id FROM be_platform_roles WHERE user_id=? UNION SELECT user_id FROM be_platform_administrators WHERE user_id=?",
      [user, user],
    ));
  }
  private async history(
    id: string,
    actor: Actor | null,
    action: string,
    reason: string,
    correlation: string,
  ) {
    await this.c.execute(
      "INSERT INTO be_assisted_recovery_history(id,request_id,actor_id,action,justification) VALUES (?,?,?,?,?)",
      [randomHex(16), id, actor?.userId ?? null, action, reason],
    );
    if (actor)
      await audit(
        this.c,
        actor,
        correlation,
        action,
        "recovery_request",
        id,
        reason,
      );
  }
  async request(data: Record<string, unknown>) {
    await this.requireReady();
    const identifier = contactEmail(data["identifier"]),
      reason = text(data, "reason", 1000),
      id = randomHex(16);
    await transaction(this.c, async () => {
      const u = await one(
        this.c,
        "SELECT u.id FROM be_login_identifiers l JOIN be_users u ON u.id=l.user_id JOIN be_contacts ct ON ct.user_id=u.id WHERE l.identifier=? AND l.status='active' AND (u.status='active' OR (u.status='pending' AND EXISTS(SELECT 1 FROM be_account_setup_grants g WHERE g.user_id=u.id AND g.purpose='recovery' AND g.used_at IS NULL))) AND ct.verified_at IS NOT NULL FOR UPDATE",
        [identifier],
      );
      let user = u ? String(u["id"]) : null;
      if (
        user &&
        ((await this.protectedIdentity(user)) ||
          (await one(
            this.c,
            "SELECT id FROM be_assisted_recovery_requests WHERE open_user_id=?",
            [user],
          )))
      )
        user = null;
      await this.c.execute(
        "INSERT INTO be_assisted_recovery_requests(id,requested_identifier,user_id,open_user_id,reason) VALUES (?,?,?,?,?)",
        [id, identifier, user, user, reason],
      );
      await this.history(
        id,
        null,
        "assistance_requested",
        "Customer submitted a recovery request; identity has not been verified.",
        randomHex(12),
      );
    });
    return {
      reference: id,
      status: "received",
      submittedAt: new Date().toISOString(),
      message:
        "Your request has been recorded. Keep this reference and contact official Blitz support. Never send passwords, authenticator codes or recovery codes. Assistance requires independent identity verification; this response does not confirm whether an account exists.",
    };
  }
  async recoveryRead(actor: Actor, url: URL) {
    await this.requireReady();
    await permit(
      this.c,
      actor,
      actor.platformRole === "internal_admin"
        ? "platform.recovery.review"
        : "platform.recovery.manage",
      String(actor.platformRole),
    );
    const page = Math.max(
        1,
        Math.min(10000, Math.floor(Number(url.searchParams.get("page"))) || 1),
      ),
      offset = (page - 1) * 25;
    const status = url.searchParams.get("status") ?? "open";
    if (
      ![
        "open",
        "all",
        "received",
        "verified",
        "approved",
        "rejected",
        "completed",
      ].includes(status)
    )
      throw new ApiError(
        422,
        "invalid_status",
        "Choose a valid recovery status.",
      );
    const where =
        status === "all"
          ? ""
          : status === "open"
            ? " WHERE r.status IN ('received','verified','approved')"
            : " WHERE r.status=?",
      args = status === "all" || status === "open" ? [] : [status];
    const items = await rows(
      this.c,
      `SELECT r.id,r.requested_identifier,r.user_id,r.reason,r.status,r.high_risk,r.verification_note,r.verification_methods,r.verified_by,r.reviewed_by,r.created_at,u.name,u.status AS account_status,ct.email AS verified_contact,EXISTS(SELECT 1 FROM be_mfa m WHERE m.user_id=u.id AND m.verified_at IS NOT NULL) AS mfa_enrolled FROM be_assisted_recovery_requests r LEFT JOIN be_users u ON u.id=r.user_id LEFT JOIN be_contacts ct ON ct.user_id=u.id AND ct.verified_at IS NOT NULL${where} ORDER BY r.created_at DESC,r.id LIMIT 25 OFFSET ${offset}`,
      args,
    );
    for (const item of items) {
      item["memberships"] = item["user_id"]
        ? await rows(
            this.c,
            "SELECT b.name,m.role,m.status FROM be_memberships m JOIN be_businesses b ON b.id=m.business_id WHERE m.user_id=?",
            [item["user_id"]],
          )
        : [];
      item["history"] = await rows(
        this.c,
        "SELECT action,justification,created_at FROM be_assisted_recovery_history WHERE request_id=? ORDER BY created_at DESC LIMIT 100",
        [item["id"]],
      );
    }
    return {
      items,
      page,
      pageSize: 25,
      total: Number(
        (
          await one(
            this.c,
            "SELECT COUNT(*) AS n FROM be_assisted_recovery_requests r" + where,
            args,
          )
        )?.["n"],
      ),
      supportInstructions:
        "Use established support channels and independently verified evidence. Do not collect passwords, MFA codes or recovery codes.",
    };
  }
  async recoveryAction(
    actor: Actor,
    s: Session,
    data: Record<string, unknown>,
    correlation: string,
  ) {
    await this.requireReady();
    const action = text(data, "action", 30),
      review = action === "review";
    await permit(
      this.c,
      actor,
      review ? "platform.recovery.review" : "platform.recovery.manage",
      review ? "internal_admin" : "products_admin",
    );
    freshRecoveryAssurance(s);
    const id = text(data, "requestId", 32),
      reason = text(data, "justification", 1000);
    if (reason.length < 20) throw unavailable();
    return transaction(this.c, async () => {
      const r = await one(
        this.c,
        "SELECT * FROM be_assisted_recovery_requests WHERE id=? FOR UPDATE",
        [id],
      );
      if (!r || ["completed", "rejected"].includes(String(r["status"])))
        throw unavailable();
      if (action === "reject") {
        await this.c.execute(
          "UPDATE be_assisted_recovery_requests SET status='rejected',open_user_id=NULL,updated_at=UTC_TIMESTAMP() WHERE id=?",
          [id],
        );
        await this.history(id, actor, "recovery_rejected", reason, correlation);
        return { message: "Recovery request rejected." };
      }
      if (!r["user_id"] || (await this.protectedIdentity(String(r["user_id"]))))
        throw unavailable();
      const user = String(r["user_id"]),
        u = await one(
          this.c,
          "SELECT u.*,ct.email AS contact_email,ct.verified_at FROM be_users u JOIN be_contacts ct ON ct.user_id=u.id WHERE u.id=? FOR UPDATE",
          [user],
        );
      if (
        !u ||
        (u["status"] !== "active" &&
          !(
            u["status"] === "pending" &&
            (await one(
              this.c,
              "SELECT user_id FROM be_account_setup_grants WHERE user_id=? AND purpose='recovery' AND used_at IS NULL",
              [user],
            ))
          )) ||
        !u["verified_at"] ||
        String(data["confirmIdentifier"] ?? "")
          .trim()
          .toLowerCase() !== String(u["email"]).toLowerCase() ||
        user === actor.userId ||
        (await this.protectedIdentity(user))
      )
        throw unavailable();
      if (action === "verify") {
        const verification = identityVerification(data);
        const ownership = await one(
          this.c,
          "SELECT id FROM be_memberships WHERE user_id=? AND role IN ('main_owner','co_owner') LIMIT 1",
          [user],
        );
        const highRisk =
          !!ownership ||
          data["suspectedTakeover"] === true ||
          /takeover|compromis|stolen/i.test(String(r["reason"]));
        await this.c.execute(
          "UPDATE be_assisted_recovery_requests SET status='verified',verification_note=?,verification_methods=?,verified_by=?,reviewed_by=NULL,high_risk=?,updated_at=UTC_TIMESTAMP() WHERE id=?",
          [
            verification.note,
            JSON.stringify(verification.methods),
            actor.userId,
            highRisk ? 1 : 0,
            id,
          ],
        );
        await this.history(
          id,
          actor,
          "identity_verification_recorded",
          reason,
          correlation,
        );
        return {
          message: highRisk
            ? "Independent Internal Admin review is required."
            : "Identity verification recorded.",
        };
      }
      if (action === "review") {
        if (
          r["status"] !== "verified" ||
          !r["verified_by"] ||
          String(r["verified_by"]) === actor.userId ||
          user === actor.userId
        )
          throw unavailable();
        await this.c.execute(
          "UPDATE be_assisted_recovery_requests SET status='approved',reviewed_by=?,updated_at=UTC_TIMESTAMP() WHERE id=?",
          [actor.userId, id],
        );
        await this.history(
          id,
          actor,
          "independent_recovery_approved",
          reason,
          correlation,
        );
        return { message: "Independent review recorded." };
      }
      if (
        !["password-reset", "recover"].includes(action) ||
        !r["verified_by"] ||
        !["verified", "approved"].includes(String(r["status"])) ||
        (Number(r["high_risk"]) === 1 &&
          (!r["reviewed_by"] ||
            String(r["reviewed_by"]) === String(r["verified_by"])))
      )
        throw unavailable();
      if (
        !(await one(
          this.c,
          "SELECT id FROM be_assisted_recovery_history WHERE request_id=? AND action='identity_verification_recorded' AND created_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 DAY) LIMIT 1",
          [id],
        ))
      )
        throw new ApiError(
          409,
          "verification_expired",
          "Repeat independent identity verification before recovery.",
        );
      if (
        await one(
          this.c,
          "SELECT h.id FROM be_assisted_recovery_history h JOIN be_assisted_recovery_requests rr ON rr.id=h.request_id WHERE rr.user_id=? AND h.action IN ('assisted_recovery_completed','assisted_password_reset_issued') AND h.created_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 HOUR) LIMIT 1",
          [user],
        )
      )
        throw new ApiError(
          409,
          "recovery_cooldown",
          "A recent recovery is already in progress. Review its outcome before reissuing.",
        );
      const identifier = await one(
        this.c,
        "SELECT id FROM be_login_identifiers WHERE user_id=? AND kind='email' AND status='active'",
        [user],
      );
      if (!identifier) throw unavailable();
      if (action === "password-reset" && u["status"] !== "active")
        throw unavailable();
      let token = randomHex();
      const time = now();
      await this.c.execute(
        "UPDATE be_identity_resets SET used_at=? WHERE user_id=? AND used_at IS NULL",
        [time, user],
      );
      if (action === "password-reset") {
        await this.c.execute(
          "INSERT INTO be_identity_resets(id,user_id,identifier_id,token_hash,expires_at) VALUES (?,?,?,?,?)",
          [randomHex(16), user, identifier["id"], digest(token), time + 1800],
        );
        await enqueue(
          this.c,
          String(u["contact_email"]),
          "Blitz Elements requested password recovery",
          this.config.origin + "/reset-password#token=" + token,
        );
      } else {
        const setup = setupToken(user, String(u["contact_email"]));
        token = setup.token;
        await this.c.execute(
          "UPDATE be_users SET password_hash='!activation-required',status='pending',session_version=session_version+1 WHERE id=?",
          [user],
        );
        await this.c.execute(
          "UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL",
          [time, user],
        );
        await this.c.execute(
          "UPDATE be_trusted_devices SET revoked_at=?,revocation_reason='assisted_recovery' WHERE user_id=? AND revoked_at IS NULL",
          [time, user],
        );
        await this.c.execute(
          "UPDATE be_recovery_codes SET used_at=COALESCE(used_at,UTC_TIMESTAMP()) WHERE user_id=?",
          [user],
        );
        await this.c.execute(
          "UPDATE be_mfa SET secret_cipher=?,verified_at=NULL,last_step=-1 WHERE user_id=?",
          [
            await seal(
              generateSecret(),
              process.env["MFA_ENCRYPTION_KEY"] ?? "",
            ),
            user,
          ],
        );
        await this.c.execute(
          "UPDATE be_identity_invitations SET revoked_at=? WHERE user_id=? AND accepted_at IS NULL AND revoked_at IS NULL",
          [time, user],
        );
        await this.c.execute(
          "UPDATE be_tokens SET consumed_at=UTC_TIMESTAMP() WHERE user_id=? AND consumed_at IS NULL",
          [user],
        );
        await this.c.execute(
          "INSERT INTO be_account_setup_grants(user_id,purpose,token_hash,expires_at,created_at) VALUES (?,'recovery',?,?,?) ON DUPLICATE KEY UPDATE purpose='recovery',token_hash=VALUES(token_hash),temporary_hash=NULL,expires_at=VALUES(expires_at),used_at=NULL,created_at=VALUES(created_at),local_assurance=0",
          [user, setup.hash, time + 3600, time],
        );
        await enqueue(
          this.c,
          String(u["contact_email"]),
          "Blitz Elements assisted account recovery",
          `An independently verified recovery was approved. Previous passwords, sessions, devices and recovery codes were invalidated. Personally establish a new permanent password and enroll a new authenticator: ${this.config.origin}/account-activation#token=${token}\nThis one-time link expires in one hour. Contact official support immediately if unexpected.`,
        );
      }
      await this.c.execute(
        "UPDATE be_assisted_recovery_requests SET status='completed',open_user_id=NULL,updated_at=UTC_TIMESTAMP() WHERE id=?",
        [id],
      );
      await this.history(
        id,
        actor,
        action === "recover"
          ? "assisted_recovery_completed"
          : "assisted_password_reset_issued",
        reason,
        correlation,
      );
      await this.c.execute(
        "INSERT INTO be_security_events(id,user_id,event,result,correlation_id) VALUES (?,?,?,'success',?)",
        [
          randomHex(16),
          user,
          action === "recover"
            ? "assisted_recovery_completed"
            : "assisted_password_reset_issued",
          correlation,
        ],
      );
      return {
        message:
          "Recovery instructions were queued to the previously verified contact. No customer session was created.",
      };
    });
  }
  async activate(data: Record<string, unknown>) {
    await this.requireReady();
    const token = text(data, "token", 64);
    if (!/^[a-f0-9]{64}$/.test(token)) throw unavailable();
    const hash = await passwordHash(onboardingPassword(data));
    return transaction(this.c, async () => {
      const selector = setupIdentity(token);
      if (!selector) throw unavailable();
      const grant = await one(
        this.c,
        "SELECT g.*,ct.email AS setup_email FROM be_account_setup_grants g JOIN be_contacts ct ON ct.user_id=g.user_id WHERE g.user_id=? FOR UPDATE",
        [selector],
      );
      if (
        !grant ||
        !setupMatches(
          token,
          String(grant["setup_email"]),
          String(grant["token_hash"]),
        ) ||
        grant["used_at"] ||
        Number(grant["expires_at"]) <= now()
      )
        throw unavailable();
      const user = String(grant["user_id"]);
      const u = await one(
        this.c,
        "SELECT status FROM be_users WHERE id=? FOR UPDATE",
        [user],
      );
      if (
        !u ||
        u["status"] !== "pending" ||
        (await one(
          this.c,
          "SELECT user_id FROM be_platform_roles WHERE user_id=?",
          [user],
        ))
      )
        throw unavailable();
      if (grant["purpose"] !== "recovery") throw unavailable();
      if (
        Number(grant["local_assurance"]) === 1 &&
        !(this.config.localXampp || this.config.isolatedMigrationTest)
      )
        throw unavailable();
      await this.c.execute(
        "UPDATE be_account_setup_grants SET used_at=?,temporary_hash=NULL WHERE user_id=?",
        [now(), user],
      );
      await this.c.execute(
        "UPDATE be_users SET password_hash=?,status='active',email_verified_at=CASE WHEN ?=1 THEN email_verified_at ELSE COALESCE(email_verified_at,UTC_TIMESTAMP()) END,session_version=session_version+1 WHERE id=?",
        [hash, Number(grant["local_assurance"]), user],
      );
      if (Number(grant["local_assurance"]) === 1)
        await this.c.execute(
          "INSERT INTO be_contact_assurance(user_id,basis) VALUES (?,'local_operator') ON DUPLICATE KEY UPDATE basis='local_operator'",
          [user],
        );
      else
        await this.c.execute(
          "UPDATE be_contacts SET verified_at=COALESCE(verified_at,UTC_TIMESTAMP()) WHERE user_id=?",
          [user],
        );
      await this.c.execute(
        "INSERT INTO be_security_events(id,user_id,event,result,correlation_id) VALUES (?,?,'restricted_activation_completed','success',?)",
        [randomHex(16), user, randomHex(12)],
      );
      const contact = await one(
        this.c,
        "SELECT email FROM be_contacts WHERE user_id=?",
        [user],
      );
      if (contact)
        await enqueue(
          this.c,
          String(contact["email"]),
          "Blitz Elements permanent password established",
          "Your permanent password has been established. Sign in and complete mandatory authenticator enrollment. If unexpected, contact official support.",
        );
      return {
        message:
          "Password established. Sign in to complete mandatory authenticator enrollment.",
        destination: "/login",
      };
    });
  }
}
