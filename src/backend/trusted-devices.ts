import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { digest, randomHex } from "./crypto.ts";
import { ApiError } from "./http.ts";
import type { configuration } from "./config.ts";
import { timingSafeEqual } from "node:crypto";

export class TrustedDevices {
  constructor(
    private c: PoolConnection,
    private config: ReturnType<typeof configuration>,
    private request: Request,
    private headers: Headers,
  ) {}
  days(platform: unknown) {
    if (
      platform !== null &&
      (process.env["TRUST_ADMIN_ENABLED"] ??
        (this.config.production ? "0" : "1")) !== "1"
    )
      return 0;
    return Math.max(
      0,
      Math.min(
        365,
        Number(
          process.env[
            platform !== null ? "TRUST_ADMIN_DAYS" : "TRUST_SUBSCRIBER_DAYS"
          ] ?? (platform !== null ? "7" : "30"),
        ),
      ),
    );
  }
  name(identifier: string) {
    return (
      "blitz_trust_" +
      digest(
        this.config.origin + "|" + this.config.database + "|" + identifier,
      ).slice(0, 24)
    );
  }
  value(identifier: string) {
    return (
      (this.request.headers.get("cookie") ?? "")
        .split(";")
        .map((s) => s.trim())
        .find((s) => s.startsWith(this.name(identifier) + "="))
        ?.slice(this.name(identifier).length + 1) ?? ""
    );
  }
  selector(identifier: string) {
    return (
      /^([a-f0-9]{32})\.[a-f0-9]{64}$/.exec(this.value(identifier))?.[1] ?? null
    );
  }
  cookie(identifier: string, value: string, expiry: number) {
    this.headers.append(
      "Set-Cookie",
      `${this.name(identifier)}=${value}; Path=/api/v1; HttpOnly; SameSite=Lax; Max-Age=${Math.max(0, expiry - Math.floor(Date.now() / 1000))}${this.config.production ? "; Secure" : ""}`,
    );
  }
  async consume(
    user: RowDataPacket,
    login: RowDataPacket,
    scope: { membership: RowDataPacket | null; platform: string | null },
  ) {
    if (!this.days(scope.platform)) return null;
    const parts = /^([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(
      this.value(String(login["id"])),
    );
    if (!parts) return null;
    // Caller owns transaction: row lock and secret rotation must commit together.
    const [rows] = await this.c.execute<RowDataPacket[]>(
      "SELECT * FROM be_trusted_devices WHERE id=? FOR UPDATE",
      [parts[1]!],
    );
    const r = rows[0];
    const time = Math.floor(Date.now() / 1000);
    if (
      !r ||
      String(r["user_id"]) !== String(user["id"]) ||
      String(r["identifier_id"]) !== String(login["id"]) ||
      Buffer.byteLength(String(r["secret_hash"])) !== 64 ||
      !timingSafeEqual(
        Buffer.from(String(r["secret_hash"])),
        Buffer.from(digest(parts[2]!)),
      )
    )
      return null;
    const role = scope.platform ?? scope.membership?.["role"] ?? "main_owner";
    if (
      r["revoked_at"] ||
      Number(r["expires_at"]) <= time ||
      Number(r["version"]) !== Number(user["session_version"]) ||
      String(r["membership_id"] ?? "") !==
        String(scope.membership?.["id"] ?? "") ||
      r["platform_role"] !== scope.platform ||
      r["role_snapshot"] !== role
    ) {
      if (!r["revoked_at"])
        await this.c.execute(
          "UPDATE be_trusted_devices SET revoked_at=?,revocation_reason=? WHERE id=?",
          [
            time,
            Number(r["expires_at"]) <= time ? "expired" : "context_changed",
            r["id"],
          ],
        );
      if (!r["revoked_at"] && Number(r["expires_at"]) <= time)
        await this.c.execute(
          "INSERT INTO be_security_events(id,user_id,event,result,correlation_id) VALUES (?,?,'device_trust_expired','denied',?)",
          [randomHex(16), r["user_id"], randomHex(12)],
        );
      return null;
    }
    const secret = randomHex();
    await this.c.execute(
      "UPDATE be_trusted_devices SET secret_hash=?,last_used_at=? WHERE id=?",
      [digest(secret), time, r["id"]],
    );
    this.cookie(
      String(login["id"]),
      r["id"] + "." + secret,
      Number(r["expires_at"]),
    );
    return r;
  }
  async establish(s: RowDataPacket) {
    const days = this.days(s["platform_role"]);
    if (!days)
      throw new ApiError(
        403,
        "device_trust_disabled",
        "Device trust is disabled by policy.",
      );
    const id = randomHex(16),
      secret = randomHex(),
      time = Math.floor(Date.now() / 1000),
      browser = (
        this.request.headers.get("user-agent") ?? "Unknown browser"
      ).slice(0, 200),
      os =
        ["Windows", "Android", "iPhone", "iPad", "Macintosh", "Linux"].find(
          (v) => browser.includes(v),
        ) ?? "Unknown";
    await this.c.execute(
      "INSERT INTO be_trusted_devices(id,user_id,identifier_id,membership_id,platform_role,role_snapshot,secret_hash,version,display_name,browser,os,created_at,last_used_at,expires_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      [
        id,
        s["user_id"],
        s["identifier_id"],
        s["membership_id"],
        s["platform_role"],
        s["role"],
        digest(secret),
        s["version"],
        "Trusted browser",
        browser,
        os,
        time,
        time + 0,
        time + days * 86400,
      ],
    );
    this.cookie(
      String(s["identifier_id"]),
      id + "." + secret,
      time + days * 86400,
    );
    return id;
  }
  async list(s: RowDataPacket) {
    const [rows] = await this.c.execute<RowDataPacket[]>(
      "SELECT id,identifier_id,display_name,browser,os,created_at,last_used_at,expires_at,revoked_at,revocation_reason FROM be_trusted_devices WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT 100",
      [s["user_id"]],
    );
    return rows.map((r) => {
      const current = this.selector(String(r["identifier_id"])) === r["id"];
      const { identifier_id: _identifier, ...rest } = r;
      return {
        ...rest,
        current,
        status: r["revoked_at"]
          ? "revoked"
          : Number(r["expires_at"]) <= Date.now() / 1000
            ? "expired"
            : "active",
      };
    });
  }
  async manage(s: RowDataPacket, data: Record<string, unknown>) {
    const id = data["deviceId"],
      action = data["action"];
    if (
      typeof id !== "string" ||
      id.length > 32 ||
      !["remove", "remove_and_signout", "rename"].includes(String(action)) ||
      (id === "all" && action === "rename")
    )
      throw new ApiError(
        422,
        "invalid_action",
        "Invalid trusted-device action.",
      );
    const condition = "user_id=?" + (id === "all" ? "" : " AND id=?"),
      args = id === "all" ? [s["user_id"]] : [s["user_id"], id];
    await this.c.beginTransaction();
    try {
      const [rows] = await this.c.execute<RowDataPacket[]>(
        "SELECT id,identifier_id FROM be_trusted_devices WHERE " +
          condition +
          " FOR UPDATE",
        args,
      );
      if (!rows.length && id !== "all")
        throw new ApiError(404, "not_found", "Trusted device unavailable.");
      if (action === "rename") {
        const name = data["name"];
        if (typeof name !== "string" || !name.trim() || name.length > 100)
          throw new ApiError(422, "invalid_name", "Invalid device name.");
        await this.c.execute(
          "UPDATE be_trusted_devices SET display_name=? WHERE " + condition,
          [name.trim(), ...args],
        );
      } else {
        await this.c.execute(
          "UPDATE be_trusted_devices SET revoked_at=?,revocation_reason='removed_by_account_owner' WHERE " +
            condition +
            " AND revoked_at IS NULL",
          [Math.floor(Date.now() / 1000), ...args],
        );
        for (const row of rows) {
          if (this.selector(String(row["identifier_id"])) === row["id"])
            this.cookie(String(row["identifier_id"]), "", 0);
          if (action === "remove_and_signout")
            await this.c.execute(
              "UPDATE be_auth_sessions SET revoked_at=? WHERE id IN(SELECT session_id FROM be_session_policy WHERE trust_id=?) AND revoked_at IS NULL",
              [Math.floor(Date.now() / 1000), row["id"]],
            );
        }
      }
      await this.c.commit();
    } catch (e) {
      await this.c.rollback();
      throw e;
    }
    return {
      message:
        action === "rename"
          ? "Device renamed."
          : "Device trust removed. " +
            (action === "remove_and_signout"
              ? "Associated sessions signed out."
              : "Active sessions remain; subsequent login requires two-factor authentication."),
    };
  }
  async forget(s: RowDataPacket) {
    const id = this.selector(String(s["identifier_id"]));
    if (id)
      await this.c.execute(
        "UPDATE be_trusted_devices SET revoked_at=?,revocation_reason='signout_and_forget' WHERE id=? AND user_id=? AND identifier_id=? AND revoked_at IS NULL",
        [Math.floor(Date.now() / 1000), id, s["user_id"], s["identifier_id"]],
      );
    this.cookie(String(s["identifier_id"]), "", 0);
  }
}
