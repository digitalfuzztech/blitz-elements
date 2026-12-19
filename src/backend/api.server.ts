import "@tanstack/react-start/server-only";
import type {
  PoolConnection,
  RowDataPacket,
  ResultSetHeader,
} from "mysql2/promise";
import { timingSafeEqual } from "node:crypto";
import { generateSecret, generate, generateURI } from "otplib";
import QRCode from "qrcode";
import { configuration } from "./config.ts";
import { database } from "./database.ts";
import { digest, randomHex, passwordVerify, seal, open } from "./crypto.ts";
import { administrationRead } from "./administration.ts";
import { ApiError, requestBody } from "./http.ts";
import { identityAction } from "./identity.ts";
import { TrustedDevices } from "./trusted-devices.ts";
import { enqueue } from "./mail.ts";
import { accountAction } from "./account.ts";
import { adminWrite } from "./admin-writes.ts";
import { audit } from "./admin-common.ts";
import { catalogue } from "./products.ts";
import { requestSecurity } from "./request-security.ts";
import { passwordNeedsRehash, passwordHash } from "./crypto.ts";
import { rateLimit as throttle } from "./rate-limits.ts";
import { authorityFingerprint } from "./authority.ts";
import { text } from "./admin-common.ts";
import { browserCookieName, browserCookie } from "./cookies.ts";
const now = () => Math.floor(Date.now() / 1000);
const same = (a: string, b: string) => {
  const first = Buffer.from(a);
  const second = Buffer.from(b);
  return first.length === second.length && timingSafeEqual(first, second);
};
const denied = () => {
  throw new ApiError(
    401,
    "invalid_credentials",
    "Unable to sign in with these credentials.",
  );
};
const destination = (role: string) =>
  role === "internal_admin"
    ? "/admin/internal"
    : role === "products_admin"
      ? "/admin/products"
      : `/account/verify/${role}`;
async function one(
  c: PoolConnection,
  sql: string,
  args: (string | number | boolean | null)[] = [],
) {
  const [r] = await c.execute<RowDataPacket[]>(sql, args);
  return r[0];
}
async function all(
  c: PoolConnection,
  sql: string,
  args: (string | number | boolean | null)[] = [],
) {
  const [r] = await c.execute<RowDataPacket[]>(sql, args);
  return r;
}
let runtime:
  | Promise<{
      config: ReturnType<typeof configuration>;
      db: ReturnType<typeof database>;
    }>
  | undefined;
async function getRuntime() {
  return (runtime ??= (async () => {
    const config =
      process.env["APP_ENV"] === "test" &&
      process.env["BLITZ_MIGRATION_TEST_AUTHORIZED"] === "1"
        ? (
            await import("../../scripts/migration-test-config.ts")
          ).testConfiguration()
        : configuration();
    return { config, db: database(config) };
  })());
}
async function scope(c: PoolConnection, id: RowDataPacket) {
  if (id["kind"] === "business") {
    const m = await one(
      c,
      "SELECT m.id,m.business_id,m.role,b.name FROM be_memberships m JOIN be_business_identity bi ON bi.business_id=m.business_id JOIN be_businesses b ON b.id=m.business_id WHERE m.id=? AND m.user_id=? AND m.status='active' AND bi.status='active'",
      [id["membership_id"], id["user_id"]],
    );
    if (!m || m["role"] === "main_owner") denied();
    return { membership: m!, platform: null };
  }
  const roles = await all(
    c,
    "SELECT role FROM be_platform_roles WHERE user_id=? AND enabled=1 ORDER BY role",
    [id["user_id"]],
  );
  if (roles.length > 1) denied();
  if (roles.length) {
    if (
      await one(
        c,
        "SELECT m.id FROM be_memberships m JOIN be_ownership o ON o.membership_id=m.id WHERE m.user_id=? AND m.status='active' LIMIT 1",
        [id["user_id"]],
      )
    )
      denied();
    return { membership: null, platform: String(roles[0]!["role"]) };
  }
  const members = await all(
    c,
    "SELECT m.id,m.business_id,m.role,b.name FROM be_memberships m JOIN be_ownership o ON o.membership_id=m.id AND o.business_id=m.business_id JOIN be_business_identity bi ON bi.business_id=m.business_id JOIN be_businesses b ON b.id=m.business_id WHERE m.user_id=? AND m.role='main_owner' AND m.status='active' AND bi.status='active'",
    [id["user_id"]],
  );
  if (
    members.length === 0 &&
    (await one(
      c,
      "SELECT user_id FROM be_pending_owners WHERE user_id=? AND status='activated'",
      [id["user_id"]],
    ))
  )
    return { membership: null, platform: null };
  if (members.length !== 1) denied();
  return { membership: members[0]!, platform: null };
}
export async function handleApi(request: Request): Promise<Response> {
  const requestId = randomHex(12);
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    "X-Request-ID": requestId,
  });
  const respond = (data: object, status = 200) =>
    new Response(JSON.stringify({ ...data, requestId }), { status, headers });
  let c: PoolConnection | undefined;
  try {
    const path =
      new URL(request.url).pathname
        .replace(/^\/api\/v1/, "")
        .replace(/\/+$/, "") || "/";
    if (path === "/auth/register")
      throw new ApiError(
        403,
        "invitation_required",
        "Registration is invitation-only.",
      );
    if (/^\/(products|orders|webhooks)(\/|$)/.test(path))
      throw new ApiError(503, "not_launched", "This service is not available.");
    if (["/businesses", "/invitations/accept"].includes(path))
      throw new ApiError(
        503,
        "foundation_pending",
        "This workflow is not available yet.",
      );
    const { config, db } = await getRuntime();
    const security = requestSecurity(request, config);
    c = await db.connection();
    const cookieName = browserCookieName(config);
    const cookies = request.headers.get("cookie") ?? "";
    let token =
      cookies
        .split(";")
        .map((s) => s.trim())
        .find((s) => s.startsWith(cookieName + "="))
        ?.slice(cookieName.length + 1) ?? "";
    let browser = /^[a-f0-9]{64}$/.test(token)
      ? await one(
          c,
          "SELECT * FROM be_browser_sessions WHERE token_hash=? AND expires_at>?",
          [digest(token), now()],
        )
      : undefined;
    const setCookie = (expiry?: number) =>
      headers.append("Set-Cookie", browserCookie(config, token, expiry));
    if (!browser) {
      await throttle(c, "node-anonymous-bootstrap|" + security.clientIp, 10000);
      await c.execute(
        "DELETE FROM be_browser_sessions WHERE expires_at<=? LIMIT 100",
        [now()],
      );
      token = randomHex();
      browser = {
        token_hash: digest(token),
        csrf_token: randomHex(),
        auth_session_id: null,
        created_at: now(),
        expires_at: now() + 43200,
      } as RowDataPacket;
      await c.execute(
        "INSERT INTO be_browser_sessions(token_hash,csrf_token,created_at,expires_at) VALUES (?,?,?,?)",
        [
          browser["token_hash"],
          browser["csrf_token"],
          browser["created_at"],
          browser["expires_at"],
        ],
      );
      setCookie();
    }
    const rotate = async (auth: string | null, expiry = now() + 43200) => {
      await c!.execute("DELETE FROM be_browser_sessions WHERE token_hash=?", [
        digest(token),
      ]);
      token = randomHex();
      browser = {
        token_hash: digest(token),
        csrf_token: randomHex(),
        auth_session_id: auth,
        created_at: now(),
        expires_at: expiry,
      } as RowDataPacket;
      await c!.execute(
        "INSERT INTO be_browser_sessions(token_hash,csrf_token,auth_session_id,created_at,expires_at) VALUES (?,?,?,?,?)",
        [browser["token_hash"], browser["csrf_token"], auth, now(), expiry],
      );
      setCookie();
    };
    const event = async (
      name: string,
      user: string | number | null = null,
      result = "success",
    ) => {
      const resultRow = await c!.execute(
        "INSERT INTO be_security_events(id,user_id,event,result,correlation_id) VALUES (?,?,?,?,?)",
        [randomHex(16), user, name, result, requestId],
      );
      if (
        user &&
        [
          "device_trusted",
          "trusted_devices_removed",
          "all_trusted_devices_removed",
          "mfa_enrollment_completed",
          "recovery_code_used",
          "password_changed",
          "password_recovery_completed",
          "mfa_reset",
          "session_revoked",
        ].includes(name) &&
        (await one(
          c!,
          "SELECT user_id FROM be_platform_roles WHERE user_id=? AND enabled=1",
          [user],
        ))
      )
        await c!.execute(
          "INSERT INTO be_admin_notifications(id,user_id,title,body,destination) VALUES (?,?,?,?,?)",
          [
            randomHex(16),
            user,
            "Account security update",
            name
              .replaceAll("_", " ")
              .replaceAll("mfa", "two-factor authentication"),
            "/account/security",
          ],
        );
      return resultRow;
    };
    const devices = new TrustedDevices(c, config, request, headers);
    const contactAllowed = async (user: RowDataPacket) =>
      !!user["verified_at"] ||
      (config.localXampp &&
        !config.isolatedMigrationTest &&
        config.mode === "development" &&
        config.database === "blitz-new-dev-testing" &&
        !!(await one(
          c!,
          "SELECT user_id FROM be_contact_assurance WHERE user_id=? AND basis='local_operator'",
          [user["user_id"] ?? user["id"]],
        )));
    const notify = async (user: string, body: string) => {
      const contact = await one(
        c!,
        "SELECT user_id,email,verified_at FROM be_contacts WHERE user_id=?",
        [user],
      );
      if (contact && (await contactAllowed(contact)))
        try {
          await enqueue(
            c!,
            String(contact["email"]),
            "Blitz Elements account security",
            body,
          );
        } catch {
          console.error("Blitz security notification delivery unavailable");
        }
    };
    const current = async (
      active = true,
      lock = false,
      touch = true,
    ): Promise<
      RowDataPacket & { membership: RowDataPacket | null; role: string }
    > => {
      const r = browser!["auth_session_id"]
        ? await one(
            c!,
            `SELECT s.*,u.status AS user_status,u.name,u.session_version,ct.email,ct.verified_at,l.identifier,l.kind,l.status AS identifier_status,p.idle_seconds,p.remember_me,p.assurance,a.role_snapshot,a.permission_fingerprint FROM be_auth_sessions s JOIN be_users u ON u.id=s.user_id JOIN be_contacts ct ON ct.user_id=u.id JOIN be_login_identifiers l ON l.id=s.identifier_id AND l.user_id=s.user_id JOIN be_session_policy p ON p.session_id=s.id JOIN be_auth_authority a ON a.session_id=s.id WHERE s.id=?${lock ? " FOR UPDATE" : ""}`,
            [browser!["auth_session_id"]],
          )
        : undefined;
      if (
        !r ||
        !same(String(r["token_hash"]), digest(token)) ||
        r["revoked_at"] ||
        Number(r["expires_at"]) <= now() ||
        now() - Number(r["last_seen"]) > Number(r["idle_seconds"]) ||
        r["user_status"] !== "active" ||
        !(await contactAllowed(r)) ||
        Number(r["version"]) !== Number(r["session_version"]) ||
        r["identifier_status"] !== "active"
      )
        throw new ApiError(401, "session_expired", "Sign in again.");
      const id = await one(
        c!,
        "SELECT * FROM be_login_identifiers WHERE id=?",
        [r["identifier_id"]],
      );
      const s = await scope(c!, id!);
      const role = String(s.platform ?? s.membership?.["role"] ?? "main_owner");
      if (
        r["role_snapshot"] !== role ||
        r["permission_fingerprint"] !==
          (await authorityFingerprint(
            c!,
            String(r["user_id"]),
            role,
            s.platform,
          ))
      )
        throw new ApiError(401, "session_expired", "Sign in again.");
      if (
        String(s.membership?.["id"] ?? "") !==
          String(r["membership_id"] ?? "") ||
        s.platform !== r["platform_role"]
      )
        throw new ApiError(401, "session_expired", "Sign in again.");
      if (
        active &&
        (r["stage"] !== "active" ||
          (!r["mfa_at"] && r["assurance"] !== "trusted_device"))
      )
        throw new ApiError(
          403,
          "mfa_required",
          "Complete multi-factor authentication.",
        );
      if (touch)
        await c!.execute("UPDATE be_auth_sessions SET last_seen=? WHERE id=?", [
          now(),
          r["id"],
        ]);
      return {
        ...r,
        membership: s.membership,
        role: s.platform ?? s.membership?.["role"] ?? "main_owner",
      };
    };
    const context = (r: Awaited<ReturnType<typeof current>>) => ({
      userId: String(r["user_id"]),
      name: r["name"],
      identifier: r["identifier"],
      contactEmail: r["email"],
      accountStatus: r["user_status"],
      role: r.role,
      platformRole: r["platform_role"],
      membership: r.membership,
      emailVerified: !!r["verified_at"],
      mfaVerified: !!r["mfa_at"],
      assurance: r["mfa_at"]
        ? "password+mfa"
        : r["assurance"] === "trusted_device"
          ? "password+trusted_device"
          : "password",
      onboardingStatus:
        !r.membership && !r["platform_role"] ? "pending" : "not_applicable",
      destination: destination(String(r.role)),
    });
    const routes: Record<string, string[]> = {
      "/auth/activate": ["POST"],
      "/auth/forgot-password": ["POST"],
      "/auth/reset-password": ["POST"],
      "/auth/verify-contact": ["POST"],
      "/account/security": ["GET"],
      "/account/password": ["POST"],
      "/account/mfa/reset": ["POST"],
      "/account/recovery-codes": ["POST"],
      "/account/email-verification": ["POST"],
      "/account/reauthenticate": ["POST"],
      "/account/sessions/revoke": ["POST"],
      "/auth/session": ["GET"],
      "/catalog": ["GET"],
      "/auth/login": ["POST"],
      "/auth/staff-login": ["POST"],
      "/auth/logout": ["POST"],
      "/auth/logout-forget": ["POST"],
      "/account/trusted-devices": ["POST"],
      "/auth/mfa/enroll": ["POST"],
      "/auth/mfa/verify": ["POST"],
      "/auth/context": ["GET"],
      "/account/context": ["GET"],
    };
    if (
      /^\/account\/verify\/(internal_admin|products_admin|main_owner|co_owner|manager|staff)$/.test(
        path,
      ) ||
      path.startsWith("/administration/")
    )
      routes[path] = path.startsWith("/administration/")
        ? ["GET", "POST"]
        : ["GET"];
    if (!routes[path])
      throw new ApiError(404, "not_found", "Endpoint not available.");
    if (!routes[path]!.includes(request.method))
      throw new ApiError(
        405,
        "method_not_allowed",
        "HTTP method is not supported.",
      );
    let data: Record<string, unknown> = {};
    if (request.method !== "GET") {
      if (
        request.headers.get("origin") !== config.origin ||
        !same(
          String(browser["csrf_token"]),
          request.headers.get("x-csrf-token") ?? "",
        )
      )
        throw new ApiError(
          403,
          "csrf_failed",
          "Refresh the page and try again.",
        );
      data = await requestBody(request);
    }
    if (
      [
        "/auth/activate",
        "/auth/forgot-password",
        "/auth/reset-password",
        "/auth/verify-contact",
      ].includes(path)
    ) {
      const operation =
        path === "/auth/activate"
          ? "activation"
          : path === "/auth/reset-password"
            ? "reset"
            : path === "/auth/verify-contact"
              ? "contact-token"
              : "recovery";
      await throttle(
        c,
        "central-" + operation + "-ip|" + security.clientIp + "|",
        120,
      );
      if (path === "/auth/forgot-password")
        await throttle(
          c,
          "central-recovery-account|account|" +
            String(data["identifier"] ?? data["email"] ?? "")
              .trim()
              .toLowerCase(),
          10,
        );
      return respond(
        await identityAction(
          c,
          path,
          data,
          config.origin,
          scope,
          event,
          contactAllowed,
        ),
      );
    }
    if (path === "/catalog") return respond(await catalogue(c));
    if (path === "/auth/session") {
      let r: Awaited<ReturnType<typeof current>> | undefined;
      if (browser["auth_session_id"]) {
        try {
          r = await current(false, false, false);
        } catch (e) {
          if (!(e instanceof ApiError) || e.status === 503) throw e;
          await rotate(null);
        }
      }
      return respond({
        stage: r?.["stage"] ?? "anonymous",
        csrfToken: browser["csrf_token"],
        ...(r
          ? {
              context: r["stage"] === "active" ? context(r) : null,
              trustDays: devices.days(r["platform_role"]),
            }
          : {}),
        access: { status: "anonymous" },
        user: null,
      });
    }
    if (
      [
        "/account/password",
        "/account/mfa/reset",
        "/account/recovery-codes",
        "/account/email-verification",
      ].includes(path)
    ) {
      const r = await current();
      if (path === "/account/email-verification")
        await throttle(
          c,
          "central-contact-verification-ip|" + security.clientIp + "|",
          120,
        );
      const result = await accountAction(
        c,
        path,
        data,
        r,
        config.origin,
        event,
      );
      if (["/account/password", "/account/mfa/reset"].includes(path))
        await rotate(null);
      return respond(result);
    }
    if (path === "/auth/logout" || path === "/auth/logout-forget") {
      if (path === "/auth/logout-forget")
        await devices.forget(await current(false));
      if (browser["auth_session_id"]) {
        const loggedOut = await one(
          c,
          "SELECT user_id FROM be_auth_sessions WHERE id=?",
          [browser["auth_session_id"]],
        );
        await c.execute("UPDATE be_auth_sessions SET revoked_at=? WHERE id=?", [
          now(),
          browser["auth_session_id"],
        ]);
        if (loggedOut) await event("logout", loggedOut["user_id"]);
      }
      await rotate(null);
      return respond({ message: "Signed out." });
    }
    if (path === "/account/trusted-devices") {
      const r = await current();
      if (
        !r["mfa_at"] ||
        now() - Number(r["mfa_at"]) > 300 ||
        now() - Number(r["reauth_at"]) > 300
      )
        throw new ApiError(
          403,
          "reauthentication_required",
          "Confirm your password and second factor again.",
        );
      const result = await devices.manage(r, data);
      await event(
        data["action"] === "rename"
          ? "trusted_device_renamed"
          : data["deviceId"] === "all"
            ? "all_trusted_devices_removed"
            : "trusted_devices_removed",
        r["user_id"],
      );
      await notify(
        String(r["user_id"]),
        "Trusted-device settings changed. Review your security settings if unexpected.",
      );
      return respond(result);
    }
    if (path === "/account/reauthenticate") {
      const r = await current();
      await throttle(c, "central-reauth-ip|" + security.clientIp + "|", 120);
      await throttle(
        c,
        "central-reauth-account|account|" + String(r["user_id"]),
        10,
      );
      const user = await one(
        c,
        "SELECT password_hash FROM be_users WHERE id=?",
        [r["user_id"]],
      );
      if (
        !(await passwordVerify(
          String(user?.["password_hash"] ?? ""),
          data["password"],
        ))
      )
        denied();
      await c.beginTransaction();
      try {
        const locked = await current(true, true);
        const m = await one(
          c,
          "SELECT * FROM be_mfa WHERE user_id=? FOR UPDATE",
          [r["user_id"]],
        );
        const code = text(data, "code", 64);
        let valid = false;
        if (m && /^\d{6}$/.test(code)) {
          const secret = await open(
            String(m["secret_cipher"]),
            process.env["MFA_ENCRYPTION_KEY"] ?? "",
          );
          for (const step of [
            Math.floor(now() / 30),
            Math.floor(now() / 30) - 1,
            Math.floor(now() / 30) + 1,
          ])
            if (
              step > Number(m["last_step"]) &&
              same(await generate({ secret, epoch: step * 30 }), code)
            ) {
              await c.execute("UPDATE be_mfa SET last_step=? WHERE user_id=?", [
                step,
                r["user_id"],
              ]);
              valid = true;
              break;
            }
        } else if (/^[a-f0-9]{24}$/.test(code)) {
          const [used] = await c.execute<ResultSetHeader>(
            "UPDATE be_recovery_codes SET used_at=UTC_TIMESTAMP() WHERE user_id=? AND code_hash=? AND used_at IS NULL",
            [r["user_id"], digest(code)],
          );
          valid = used.affectedRows === 1;
          if (valid) await event("recovery_code_used", r["user_id"]);
        }
        if (!valid) denied();
        await rotate(String(r["id"]), Number(locked["expires_at"]));
        await c.execute(
          "UPDATE be_auth_sessions SET token_hash=?,reauth_at=?,mfa_at=? WHERE id=?",
          [digest(token), now(), now(), r["id"]],
        );
        await c.execute(
          "UPDATE be_session_policy SET assurance='mfa' WHERE session_id=?",
          [r["id"]],
        );
        if (r["remember_me"]) setCookie(Number(locked["expires_at"]));
        await c.commit();
      } catch (e) {
        await c.rollback();
        throw e;
      }
      return respond({ message: "Identity confirmed." });
    }
    if (path === "/account/sessions/revoke") {
      const r = await current();
      if (
        !r["mfa_at"] ||
        now() - Number(r["mfa_at"]) > 300 ||
        now() - Number(r["reauth_at"]) > 300
      )
        throw new ApiError(
          403,
          "reauthentication_required",
          "Confirm your password and second factor again.",
        );
      const id = data["sessionId"];
      if (typeof id !== "string" || id.length > 32)
        throw new ApiError(
          422,
          "invalid_session",
          "Invalid session identifier.",
        );
      if (id === "all")
        await c.execute(
          "UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL",
          [now(), r["user_id"]],
        );
      else if (id === "others")
        await c.execute(
          "UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND id<>? AND revoked_at IS NULL",
          [now(), r["user_id"], r["id"]],
        );
      else
        await c.execute(
          "UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND id=? AND revoked_at IS NULL",
          [now(), r["user_id"], id],
        );
      await event("session_revoked", r["user_id"]);
      return respond({ message: "Sessions updated." });
    }
    if (path.startsWith("/administration/")) {
      const r = await current();
      try {
        if (request.method === "POST")
          return respond(
            await adminWrite(
              c,
              path,
              data,
              {
                userId: String(r["user_id"]),
                platformRole: r["platform_role"],
              },
              r,
              requestId,
              config.origin,
            ),
          );
        return respond(
          await administrationRead(
            c,
            path,
            { userId: String(r["user_id"]), platformRole: r["platform_role"] },
            context(r),
            config.production,
            new URL(request.url),
          ),
        );
      } catch (e) {
        if (e instanceof Error && "status" in e)
          await audit(
            c,
            { userId: String(r["user_id"]), platformRole: r["platform_role"] },
            requestId,
            "administrative_request_denied",
            "endpoint",
            path.slice(0, 80),
            "Administrative request was denied",
            {},
            { httpStatus: e.status },
            null,
            "failure",
          );
        if (e instanceof Error && "status" in e && e.status === 403) {
          await event(
            "administrative_authorization_denied",
            r["user_id"],
            "denied",
          );
          throw new ApiError(403, "forbidden", e.message);
        }
        throw e;
      }
    }
    if (path === "/account/security") {
      const r = await current();
      return respond({
        context: context(r),
        currentSession: r["id"],
        trustedDevices: await devices.list(r),
        sessions: await all(
          c,
          "SELECT id,browser,stage,created_at,last_seen,expires_at FROM be_auth_sessions WHERE user_id=? AND revoked_at IS NULL AND expires_at>? ORDER BY created_at DESC LIMIT 100",
          [r["user_id"], now()],
        ),
        events: await all(
          c,
          "SELECT id,event,result,created_at FROM be_security_events WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT 50",
          [r["user_id"]],
        ),
        recoveryCodesRemaining: Number(
          (
            await one(
              c,
              "SELECT COUNT(*) AS n FROM be_recovery_codes WHERE user_id=? AND used_at IS NULL",
              [r["user_id"]],
            )
          )?.["n"],
        ),
      });
    }
    if (
      path === "/auth/context" ||
      path === "/account/context" ||
      path.startsWith("/account/verify/")
    ) {
      const r = await current();
      if (
        path.startsWith("/account/verify/") &&
        path.split("/").at(-1) !== r.role
      ) {
        await event("authorization_failed", r["user_id"], "denied");
        throw new ApiError(
          403,
          "forbidden",
          "Your role does not permit this action.",
        );
      }
      await c.execute("UPDATE be_auth_sessions SET last_seen=? WHERE id=?", [
        now(),
        r["id"],
      ]);
      return respond(context(r));
    }
    if (path === "/auth/login" || path === "/auth/staff-login") {
      const identifier = String(data["identifier"] ?? data["email"] ?? "")
        .trim()
        .toLowerCase();
      if (
        identifier.length > 254 ||
        !/^[a-z0-9][a-z0-9._+-]*@[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(
          identifier,
        )
      )
        throw new ApiError(
          422,
          "invalid_identifier",
          "Enter a valid email or Business Login ID.",
        );
      await throttle(c, "central-login-ip|" + security.clientIp + "|", 120);
      await throttle(c, "central-login-account|account|" + identifier, 10);
      const id = await one(
        c,
        "SELECT * FROM be_login_identifiers WHERE identifier=?",
        [identifier],
      );
      const u = id
        ? await one(
            c,
            "SELECT u.*,ct.verified_at FROM be_users u JOIN be_contacts ct ON ct.user_id=u.id WHERE u.id=?",
            [id["user_id"]],
          )
        : undefined;
      if (id)
        await throttle(
          c,
          "central-login-user|account|" + String(id["user_id"]),
          10,
        );
      const dummy =
        "$argon2id$v=19$m=65536,t=3,p=1$MDExMjIzMzQ0NTU2Njc3OA$Juw8/DqCUI1FofHxtTYF+9fhsBChVeQDb4jTaN6zsHQ";
      if (
        !(await passwordVerify(
          String(u?.["password_hash"] ?? dummy),
          data["password"],
        )) ||
        !u ||
        u["status"] !== "active" ||
        !(await contactAllowed(u)) ||
        id!["status"] !== "active"
      ) {
        await event("login_failed", u?.["id"] ?? null, "denied");
        denied();
      }
      const s = await scope(c, id!);
      if (passwordNeedsRehash(String(u!["password_hash"])))
        await c.execute("UPDATE be_users SET password_hash=? WHERE id=?", [
          await passwordHash(String(data["password"])),
          u!["id"],
        ]);
      const mfa = await one(
        c,
        "SELECT verified_at FROM be_mfa WHERE user_id=?",
        [u!["id"]],
      );
      let stage = mfa?.["verified_at"] ? "challenge" : "enroll";
      const sid = randomHex(16);
      await c.beginTransaction();
      try {
        if (browser["auth_session_id"])
          await c.execute(
            "UPDATE be_auth_sessions SET revoked_at=? WHERE id=?",
            [now(), browser["auth_session_id"]],
          );
        await c.execute(
          "INSERT INTO be_auth_sessions(id,token_hash,user_id,identifier_id,membership_id,platform_role,stage,version,created_at,last_seen,expires_at,browser) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
          [
            sid,
            digest(randomHex()),
            u!["id"],
            id!["id"],
            s.membership?.["id"] ?? null,
            s.platform,
            stage,
            u!["session_version"],
            now(),
            now(),
            now() + 600,
            (request.headers.get("user-agent") ?? "Unknown browser").slice(
              0,
              200,
            ),
          ],
        );
        await c.execute(
          "INSERT INTO be_session_policy(session_id,remember_me,assurance,idle_seconds) VALUES (?,?,'password',?)",
          [
            sid,
            data["rememberMe"] === true ? 1 : 0,
            data["rememberMe"] === true
              ? Number(
                  process.env[
                    s.platform
                      ? "ADMIN_REMEMBER_IDLE_SECONDS"
                      : "REMEMBER_IDLE_SECONDS"
                  ] ?? (s.platform ? "43200" : "604800"),
                )
              : Number(process.env["SESSION_IDLE_SECONDS"] ?? 1800),
          ],
        );
        const role = String(
          s.platform ?? s.membership?.["role"] ?? "main_owner",
        );
        await c.execute(
          "INSERT INTO be_auth_authority(session_id,role_snapshot,permission_fingerprint) VALUES (?,?,?)",
          [
            sid,
            role,
            await authorityFingerprint(c, String(u!["id"]), role, s.platform),
          ],
        );
        await rotate(sid, now() + 600);
        await c.execute("UPDATE be_auth_sessions SET token_hash=? WHERE id=?", [
          digest(token),
          sid,
        ]);
        await event("session_created", u!["id"]);
        await event("mfa_challenge_initiated", u!["id"]);
        const trusted = mfa?.["verified_at"]
          ? await devices.consume(u!, id!, s)
          : null;
        if (trusted) {
          stage = "active";
          const expiry =
            now() +
            (data["rememberMe"] === true
              ? Number(
                  process.env[
                    s.platform
                      ? "ADMIN_REMEMBER_ABSOLUTE_SECONDS"
                      : "REMEMBER_ABSOLUTE_SECONDS"
                  ] ?? (s.platform ? "604800" : "2592000"),
                )
              : Number(process.env["SESSION_ABSOLUTE_SECONDS"] ?? 43200));
          await rotate(sid, expiry);
          await c.execute(
            "UPDATE be_auth_sessions SET token_hash=?,stage='active',expires_at=? WHERE id=?",
            [digest(token), expiry, sid],
          );
          await c.execute(
            "UPDATE be_session_policy SET assurance='trusted_device',trust_id=?,idle_seconds=? WHERE session_id=?",
            [
              trusted["id"],
              data["rememberMe"] === true
                ? Number(
                    process.env[
                      s.platform
                        ? "ADMIN_REMEMBER_IDLE_SECONDS"
                        : "REMEMBER_IDLE_SECONDS"
                    ] ?? (s.platform ? "43200" : "604800"),
                  )
                : Number(process.env["SESSION_IDLE_SECONDS"] ?? 1800),
              sid,
            ],
          );
          if (data["rememberMe"] === true) setCookie(expiry);
          await event("trusted_device_login", u!["id"]);
        }
        await c.commit();
      } catch (e) {
        await c.rollback();
        throw e;
      }
      return respond({
        stage,
        destination:
          stage === "active"
            ? context(await current()).destination
            : "/security/verify",
      });
    }
    const r = await current(false);
    const operation = path === "/auth/mfa/enroll" ? "enroll" : "mfa";
    await throttle(
      c,
      "central-" + operation + "-ip|" + security.clientIp + "|",
      120,
    );
    await throttle(
      c,
      "central-" + operation + "-account|account|" + String(r["user_id"]),
      10,
    );
    if (path === "/auth/mfa/enroll") {
      if (r["stage"] !== "enroll")
        throw new ApiError(403, "forbidden", "Enrollment unavailable.");
      await c.beginTransaction();
      let secret: string;
      try {
        await one(c, "SELECT id FROM be_users WHERE id=? FOR UPDATE", [
          r["user_id"],
        ]);
        const m = await one(c, "SELECT * FROM be_mfa WHERE user_id=?", [
          r["user_id"],
        ]);
        if (m?.["verified_at"])
          throw new ApiError(
            409,
            "already_enrolled",
            "Use your existing authenticator.",
          );
        secret = m
          ? await open(
              String(m["secret_cipher"]),
              process.env["MFA_ENCRYPTION_KEY"] ?? "",
            )
          : generateSecret();
        if (!m)
          await c.execute(
            "INSERT INTO be_mfa(user_id,secret_cipher) VALUES (?,?)",
            [
              r["user_id"],
              await seal(secret, process.env["MFA_ENCRYPTION_KEY"] ?? ""),
            ],
          );
        await c.commit();
      } catch (e) {
        await c.rollback();
        throw e;
      }
      const uri = generateURI({
        issuer: "Blitz Elements",
        label: String(r["identifier"]),
        secret,
      });
      return respond({
        manualKey: secret,
        qrDataUrl: await QRCode.toDataURL(uri),
      });
    }
    const code = text(data, "code", 64);
    if (
      data["trustDevice"] === true &&
      (!/^\d{6}$/.test(code) || !devices.days(r["platform_role"]))
    )
      throw new ApiError(
        422,
        "fresh_authenticator_required",
        "Trust setup requires a fresh authenticator code and an enabled device policy.",
      );
    if (!["enroll", "challenge"].includes(String(r["stage"])))
      throw new ApiError(403, "forbidden", "No challenge pending.");
    let codes: string[] = [];
    await c.beginTransaction();
    try {
      const locked = await current(false, true);
      const m = await one(
        c,
        "SELECT * FROM be_mfa WHERE user_id=? FOR UPDATE",
        [locked["user_id"]],
      );
      let valid = false;
      if (m && /^\d{6}$/.test(code)) {
        const secret = await open(
          String(m["secret_cipher"]),
          process.env["MFA_ENCRYPTION_KEY"] ?? "",
        );
        for (const step of [
          Math.floor(now() / 30),
          Math.floor(now() / 30) - 1,
          Math.floor(now() / 30) + 1,
        ])
          if (
            step > Number(m["last_step"]) &&
            same(await generate({ secret, epoch: step * 30 }), code)
          ) {
            await c.execute("UPDATE be_mfa SET last_step=? WHERE user_id=?", [
              step,
              locked["user_id"],
            ]);
            valid = true;
            break;
          }
      } else if (
        locked["stage"] === "challenge" &&
        /^[a-f0-9]{24}$/.test(code)
      ) {
        const [result] = await c.execute<ResultSetHeader>(
          "UPDATE be_recovery_codes SET used_at=UTC_TIMESTAMP() WHERE user_id=? AND code_hash=? AND used_at IS NULL",
          [locked["user_id"], digest(code)],
        );
        valid = result.affectedRows === 1;
        if (valid) await event("recovery_code_used", locked["user_id"]);
      }
      if (!valid)
        throw new ApiError(401, "invalid_code", "Unable to verify this code.");
      if (locked["stage"] === "enroll") {
        await c.execute(
          "UPDATE be_mfa SET verified_at=UTC_TIMESTAMP() WHERE user_id=?",
          [locked["user_id"]],
        );
        await c.execute(
          "UPDATE be_recovery_codes SET used_at=UTC_TIMESTAMP() WHERE user_id=? AND used_at IS NULL",
          [locked["user_id"]],
        );
        codes = Array.from({ length: 10 }, () => randomHex(12));
        for (const value of codes)
          await c.execute(
            "INSERT INTO be_recovery_codes(user_id,code_hash) VALUES (?,?)",
            [locked["user_id"], digest(value)],
          );
        await event("mfa_enrollment_completed", locked["user_id"]);
      }
      const expiry =
        now() +
        (locked["remember_me"]
          ? Number(
              process.env[
                locked["platform_role"]
                  ? "ADMIN_REMEMBER_ABSOLUTE_SECONDS"
                  : "REMEMBER_ABSOLUTE_SECONDS"
              ] ?? (locked["platform_role"] ? "604800" : "2592000"),
            )
          : Number(process.env["SESSION_ABSOLUTE_SECONDS"] ?? 43200));
      const trust =
        data["trustDevice"] === true ? await devices.establish(locked) : null;
      await rotate(String(locked["id"]), expiry);
      await c.execute(
        "UPDATE be_auth_sessions SET token_hash=?,stage='active',mfa_at=?,reauth_at=?,expires_at=? WHERE id=?",
        [digest(token), now(), now(), expiry, locked["id"]],
      );
      await c.execute(
        "UPDATE be_session_policy SET assurance='mfa',trust_id=?,idle_seconds=? WHERE session_id=?",
        [
          trust,
          locked["remember_me"]
            ? Number(
                process.env[
                  locked["platform_role"]
                    ? "ADMIN_REMEMBER_IDLE_SECONDS"
                    : "REMEMBER_IDLE_SECONDS"
                ] ?? (locked["platform_role"] ? "43200" : "604800"),
              )
            : Number(process.env["SESSION_IDLE_SECONDS"] ?? 1800),
          locked["id"],
        ],
      );
      if (locked["remember_me"]) setCookie(expiry);
      await event("mfa_challenge_passed", locked["user_id"]);
      await event("login_success", locked["user_id"]);
      if (trust) await event("device_trusted", locked["user_id"]);
      await c.commit();
      if (trust)
        await notify(
          String(locked["user_id"]),
          "A new browser was trusted for password login until its fixed expiry. Review Trusted Devices in Security if unexpected.",
        );
      if (codes.length)
        await notify(
          String(locked["user_id"]),
          "Your authenticator enrollment was confirmed.",
        );
      if (code.length === 24)
        await notify(
          String(locked["user_id"]),
          "A single-use recovery code was used to sign in. Review your account security if this was unexpected.",
        );
    } catch (e) {
      await c.rollback();
      if (e instanceof ApiError && e.code === "invalid_code")
        await event("mfa_challenge_failed", r["user_id"], "denied");
      throw e;
    }
    return respond({ recoveryCodes: codes, context: context(await current()) });
  } catch (error) {
    if (!(error instanceof ApiError))
      console.error(
        "Blitz request " +
          requestId +
          " failed: " +
          (error instanceof Error ? error.constructor.name : "Unknown"),
      );
    const e =
      error instanceof ApiError
        ? error
        : new ApiError(
            503,
            "service_unavailable",
            "The service is unavailable. Please retry later.",
          );
    if (e.status === 429) headers.set("Retry-After", "900");
    return respond(
      { error: { code: e.code, message: e.message, fields: e.fields } },
      e.status,
    );
  } finally {
    c?.release();
  }
}
