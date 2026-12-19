import type { PoolConnection, ResultSetHeader } from "mysql2/promise";
import { rows, transaction, text, retryTransaction } from "./admin-common.ts";
import { ApiError } from "./http.ts";
import { randomHex, digest, passwordHash, open } from "./crypto.ts";
import { enqueue } from "./mail.ts";
import {
  normalizeIdentifier,
  reserveIdentifier,
  allocateNamespace,
  allocateMemberIdentifier,
} from "./identifiers.ts";
import { contactEmail } from "./validation.ts";
import { centralPassword } from "./validation.ts";
import type { configuration } from "./config.ts";

export async function provisionLocalAdministrator(
  c: PoolConnection,
  config: ReturnType<typeof configuration>,
  data: Record<string, unknown>,
) {
  if (
    config.mode !== "development" ||
    !config.localXampp ||
    config.isolatedMigrationTest ||
    config.database !== "blitz-new-dev-testing" ||
    config.origin !== "http://localhost:3001" ||
    process.platform !== "win32"
  )
    throw new ApiError(
      403,
      "local_operator_boundary",
      "Local operator assurance is restricted to the exact owner development boundary.",
    );
  const actual = (
    await rows(c, "SELECT DATABASE() AS db,CURRENT_USER() AS account")
  )[0];
  if (
    actual?.["db"] !== "blitz-new-dev-testing" ||
    actual["account"] !== "root@localhost"
  )
    throw new ApiError(
      403,
      "local_operator_boundary",
      "Local operator database identity mismatch.",
    );
  const role = text(data, "role", 30),
    email =
      role === "internal_admin"
        ? "admin@blitzelement.com"
        : role === "products_admin"
          ? "products@blitzelement.com"
          : null;
  if (!email)
    throw new ApiError(
      422,
      "invalid_role",
      "Invalid local administrator role.",
    );
  return transaction(c, async () => {
    const existing = (
      await rows(c, "SELECT id FROM be_users WHERE email=? FOR UPDATE", [email])
    )[0];
    if (existing) {
      if (
        !(
          await rows(
            c,
            "SELECT user_id FROM be_platform_roles WHERE user_id=? AND role=?",
            [existing["id"], role],
          )
        ).length
      )
        throw new ApiError(
          409,
          "identity_conflict",
          "Existing identity mismatch; not promoted.",
        );
      return { userId: String(existing["id"]), reused: true, changed: false };
    }
    const hash = await passwordHash(centralPassword(data));
    const [u] = await c.execute<ResultSetHeader>(
      "INSERT INTO be_users(email,name,password_hash,status) VALUES (?,?,?,'active')",
      [
        email,
        role === "internal_admin"
          ? "Blitz Internal Administrator"
          : "Blitz Products Administrator",
        hash,
      ],
    );
    const user = String(u.insertId);
    await c.execute("INSERT INTO be_contacts(user_id,email) VALUES (?,?)", [
      user,
      email,
    ]);
    await c.execute(
      "INSERT INTO be_contact_assurance(user_id,basis) VALUES (?,'local_operator')",
      [user],
    );
    await c.execute(
      "INSERT INTO be_platform_roles(user_id,role) VALUES (?,?)",
      [user, role],
    );
    await reserveIdentifier(c, user, "email", email);
    await c.execute(
      "INSERT INTO be_security_events(id,user_id,event,result,correlation_id) VALUES (?,?,'local_admin_provisioned','success',?)",
      [randomHex(16), user, randomHex(12)],
    );
    return {
      userId: user,
      reused: false,
      changed: true,
      mailboxVerified: false,
      mfaRequired: true,
    };
  });
}

export async function provisionIdentity(
  c: PoolConnection,
  data: Record<string, unknown>,
  origin: string,
): Promise<Record<string, unknown>> {
  const role = text(data, "role", 30);
  if (["internal_admin", "products_admin"].includes(role))
    return provisionAdministrator(c, data, origin);
  if (!["main_owner", "co_owner", "manager", "staff"].includes(role))
    throw new ApiError(422, "invalid_role", "Invalid role.");
  if (!process.env["MAIL_TRANSPORT"])
    throw new ApiError(503, "mail_unavailable", "Email is not configured.");
  const contact = contactEmail(data["contactEmail"]),
    name = text(data, "name", 120);
  if (
    (
      await rows(
        c,
        "SELECT id FROM be_login_identifiers WHERE identifier=? AND kind='business'",
        [contact],
      )
    ).length
  )
    throw new ApiError(
      422,
      "invalid_contact",
      "Use a real contact email, not a business login identifier.",
    );
  const encoded = JSON.stringify([
    role,
    contact,
    name,
    data["businessId"] ?? null,
    data["businessName"] ?? null,
    data["requestId"] ?? null,
  ])
    .replaceAll("/", "\\/")
    .replace(
      /[\u0080-\uffff]/g,
      (char) => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0"),
    );
  const requestKey = digest(encoded),
    hash = await passwordHash(randomHex());
  return retryTransaction(c, async () => {
    await c.execute(
      "INSERT IGNORE INTO be_invitation_requests(request_key) VALUES (?)",
      [requestKey],
    );
    const existing = (
      await rows(
        c,
        "SELECT invitation_id FROM be_invitation_requests WHERE request_key=? FOR UPDATE",
        [requestKey],
      )
    )[0]!;
    if (existing["invitation_id"]) {
      const previous = (
        await rows(
          c,
          "SELECT i.id AS invitationId,i.user_id AS userId,i.membership_id AS membershipId,m.business_id AS businessId,l.identifier FROM be_identity_invitations i LEFT JOIN be_memberships m ON m.id=i.membership_id JOIN be_login_identifiers l ON l.id=i.identifier_id WHERE i.id=?",
          [existing["invitation_id"]],
        )
      )[0]!;
      return { ...previous, reused: true };
    }
    const [created] = await c.execute<ResultSetHeader>(
      "INSERT INTO be_users(email,name,password_hash,status) VALUES (?,?,?,'pending')",
      [
        role === "main_owner" ? contact : randomHex(16) + "@identity.invalid",
        name,
        hash,
      ],
    );
    const user = String(created.insertId);
    await c.execute(
      "INSERT INTO be_contacts(user_id,email,phone) VALUES (?,?,?)",
      [
        user,
        contact,
        data["phone"] !== undefined ? text(data, "phone", 40, false) : null,
      ],
    );
    let business: string;
    if (role === "main_owner") {
      const businessName = text(data, "businessName", 120);
      const [createdBusiness] = await c.execute<ResultSetHeader>(
        "INSERT INTO be_businesses(name,business_type,currency,staff_count,timezone) VALUES (?,'Pending onboarding','NPR',1,'Asia/Kathmandu')",
        [businessName],
      );
      business = String(createdBusiness.insertId);
      await allocateNamespace(c, business, businessName);
    } else {
      business = text(data, "businessId", 20);
      if (
        !(
          await rows(
            c,
            "SELECT business_id FROM be_business_identity WHERE business_id=? AND status='active' FOR UPDATE",
            [business],
          )
        ).length
      )
        throw new ApiError(403, "forbidden", "Business unavailable.");
    }
    const [member] = await c.execute<ResultSetHeader>(
      "INSERT INTO be_memberships(user_id,business_id,role) VALUES (?,?,?)",
      [user, business, role],
    );
    const membership = String(member.insertId);
    let identifier: string;
    if (role === "main_owner") {
      await c.execute(
        "INSERT INTO be_ownership(business_id,membership_id) VALUES (?,?)",
        [business, membership],
      );
      identifier = await reserveIdentifier(c, user, "email", contact);
    } else
      identifier = await allocateMemberIdentifier(c, user, membership, name);
    const invitation = randomHex(16),
      raw = randomHex();
    await c.execute(
      "INSERT INTO be_identity_invitations(id,user_id,identifier_id,membership_id,recipient,role,issuer_id,token_hash,expires_at) VALUES (?,?,?,?,?,?,?,?,?)",
      [
        invitation,
        user,
        identifier,
        membership,
        contact,
        role,
        data["issuerId"] !== undefined ? text(data, "issuerId", 20) : null,
        digest(raw),
        Math.floor(Date.now() / 1000) + 86400,
      ],
    );
    await c.execute(
      "INSERT INTO be_security_events(id,user_id,business_id,event,result,correlation_id) VALUES (?,?,?,'invitation_created','success',?)",
      [randomHex(16), user, business, randomHex(12)],
    );
    await c.execute(
      "UPDATE be_invitation_requests SET invitation_id=? WHERE request_key=?",
      [invitation, requestKey],
    );
    await enqueue(
      c,
      contact,
      "Blitz Elements account invitation",
      origin + "/activate-account#token=" + raw,
      process.env,
      { invitationId: invitation },
    );
    return {
      userId: user,
      businessId: business,
      membershipId: membership,
      invitationId: invitation,
      identifier: (
        await rows(
          c,
          "SELECT identifier FROM be_login_identifiers WHERE id=?",
          [identifier],
        )
      )[0]?.["identifier"],
      reused: false,
    };
  });
}
export async function provisionAdministrator(
  c: PoolConnection,
  data: Record<string, unknown>,
  origin: string,
) {
  const role = text(data, "role", 30),
    email = contactEmail(data["contactEmail"]),
    name = text(data, "name", 120);
  if (
    !["internal_admin", "products_admin"].includes(role) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  )
    throw new ApiError(
      422,
      "invalid_identity",
      "Invalid administrator identity.",
    );
  if (
    process.env["APP_ENV"] === "production" &&
    (process.env["MAIL_TRANSPORT"] !== "smtp" ||
      process.env["MAIL_SENDER_CONFIRMED"] !== "1")
  )
    throw new ApiError(
      503,
      "smtp_required",
      "Approved production SMTP required.",
    );
  const hash = await passwordHash(randomHex());
  return transaction(c, async () => {
    const requestKey = digest("node-admin|" + role + "|" + email);
    await c.execute(
      "INSERT IGNORE INTO be_invitation_requests(request_key) VALUES (?)",
      [requestKey],
    );
    await rows(
      c,
      "SELECT request_key FROM be_invitation_requests WHERE request_key=? FOR UPDATE",
      [requestKey],
    );
    const existing = await rows(
      c,
      "SELECT l.user_id,r.role,u.status FROM be_login_identifiers l JOIN be_users u ON u.id=l.user_id LEFT JOIN be_platform_roles r ON r.user_id=u.id WHERE l.identifier=?",
      [email],
    );
    if (existing.length) {
      if (existing.length !== 1 || existing[0]!["role"] !== role)
        throw new ApiError(
          409,
          "identity_conflict",
          "Existing identity requires operator review.",
        );
      return {
        userId: String(existing[0]!["user_id"]),
        status: existing[0]!["status"],
        reused: true,
        changed: false,
      };
    }
    if (
      (await rows(c, "SELECT user_id FROM be_contacts WHERE email=?", [email]))
        .length
    )
      throw new ApiError(
        409,
        "identity_conflict",
        "Existing contact requires operator review.",
      );
    const [u] = await c.execute<ResultSetHeader>(
      "INSERT INTO be_users(email,name,password_hash,status) VALUES (?,?,?,'pending')",
      [email, name, hash],
    );
    const uid = String(u.insertId);
    await c.execute("INSERT INTO be_contacts(user_id,email) VALUES (?,?)", [
      uid,
      email,
    ]);
    await c.execute(
      "INSERT INTO be_platform_roles(user_id,role) VALUES (?,?)",
      [uid, role],
    );
    const [l] = await c.execute<ResultSetHeader>(
      "INSERT INTO be_login_identifiers(identifier,user_id,kind) VALUES (?,?,'email')",
      [email, uid],
    );
    const raw = randomHex(),
      id = randomHex(16);
    await c.execute(
      "INSERT INTO be_identity_invitations(id,user_id,identifier_id,recipient,role,token_hash,expires_at) VALUES (?,?,?,?,?,?,?)",
      [
        id,
        uid,
        l.insertId,
        email,
        role,
        digest(raw),
        Math.floor(Date.now() / 1000) + 86400,
      ],
    );
    const job = await enqueue(
      c,
      email,
      "Blitz Elements account invitation",
      origin + "/activate-account#token=" + raw,
      process.env,
      { invitationId: id },
    );
    await c.execute(
      "UPDATE be_invitation_requests SET invitation_id=? WHERE request_key=?",
      [id, requestKey],
    );
    await c.execute(
      "INSERT INTO be_security_events(id,user_id,event,result,correlation_id) VALUES (?,?,'invitation_created','success',?)",
      [randomHex(16), uid, randomHex(12)],
    );
    return {
      userId: uid,
      invitationId: id,
      outboxId: job,
      status: "pending",
      reused: false,
      changed: true,
    };
  });
}
export async function updateInvitation(
  c: PoolConnection,
  id: string,
  action: "resend" | "revoke",
  origin: string,
) {
  if (!/^[a-f0-9]{32}$/.test(id))
    throw new ApiError(422, "invalid_id", "Invalid invitation.");
  return transaction(c, async () => {
    const i = (
      await rows(
        c,
        "SELECT i.*,u.status AS user_status FROM be_identity_invitations i JOIN be_users u ON u.id=i.user_id WHERE i.id=? FOR UPDATE",
        [id],
      )
    )[0];
    if (
      !i ||
      i["accepted_at"] ||
      i["revoked_at"] ||
      i["user_status"] !== "pending"
    )
      throw new ApiError(
        409,
        "invitation_unavailable",
        "Invitation unavailable.",
      );
    const previousDelivery = (
      await rows(
        c,
        "SELECT outbox_id FROM be_invitation_delivery WHERE invitation_id=?",
        [id],
      )
    )[0];
    if (previousDelivery)
      await c.execute(
        "UPDATE be_security_outbox SET status='expired',payload_cipher=NULL WHERE id=? AND status IN ('pending','processing')",
        [previousDelivery["outbox_id"]],
      );
    for (const job of await rows(
      c,
      "SELECT id,payload_cipher FROM be_security_outbox WHERE status IN ('pending','processing') AND payload_cipher IS NOT NULL FOR UPDATE",
    )) {
      const payload = JSON.parse(
        await open(
          String(job["payload_cipher"]),
          process.env["MFA_ENCRYPTION_KEY"] ?? "",
        ),
      ) as { invitationId?: string };
      if (payload.invitationId === id)
        await c.execute(
          "UPDATE be_security_outbox SET status='expired',payload_cipher=NULL WHERE id=?",
          [job["id"]],
        );
    }
    if (action === "revoke")
      await c.execute(
        "UPDATE be_identity_invitations SET revoked_at=? WHERE id=?",
        [Math.floor(Date.now() / 1000), id],
      );
    else {
      const raw = randomHex();
      await c.execute(
        "UPDATE be_identity_invitations SET token_hash=?,expires_at=? WHERE id=?",
        [digest(raw), Math.floor(Date.now() / 1000) + 86400, id],
      );
      const nextJob = await enqueue(
        c,
        String(i["recipient"]),
        "Blitz Elements account invitation",
        origin + "/activate-account#token=" + raw,
        process.env,
        { invitationId: id },
      );
      if (previousDelivery)
        await c.execute(
          "UPDATE be_invitation_delivery SET outbox_id=? WHERE invitation_id=?",
          [nextJob, id],
        );
    }
    await c.execute(
      "INSERT INTO be_security_events(id,user_id,event,result,correlation_id) VALUES (?,?,?,?,?)",
      [
        randomHex(16),
        i["user_id"],
        action === "revoke" ? "invitation_revoked" : "invitation_resent",
        "success",
        randomHex(12),
      ],
    );
    return { message: "Invitation updated." };
  });
}
