import type {
  PoolConnection,
  RowDataPacket,
  ResultSetHeader,
} from "mysql2/promise";
import { rows, transaction, text, type Values } from "./admin-common.ts";
import {
  type DomainIdentity,
  requireRole,
  effectiveRole,
  invitationRole,
  activeGrant,
} from "./domain-policy.ts";
import { product, catalogue, productContract } from "./products.ts";
import { requireFeature } from "./entitlements.ts";
import { ApiError } from "./http.ts";
import { randomHex, digest } from "./crypto.ts";
import { sendMail } from "./mail.ts";
import { normalizeIdentifier } from "./identifiers.ts";
import { contactEmail } from "./validation.ts";
import {
  adminTestingScope,
  complimentaryAccess,
  phase35Ready,
  availableProducts,
} from "./access-grants.ts";
export class Platform {
  constructor(
    private c: PoolConnection,
    private identity: DomainIdentity,
    private origin: string,
  ) {}
  catalog() {
    return catalogue(this.c);
  }
  async access(user: RowDataPacket) {
    const memberships = await rows(
      this.c,
      "SELECT m.id,m.business_id,m.product_code,m.role,b.name,bp.owner_membership_id FROM be_product_memberships m JOIN be_business_products bp ON bp.business_id=m.business_id AND bp.product_code=m.product_code JOIN be_businesses b ON b.id=m.business_id WHERE m.user_id=? AND m.status='active'",
      [user["id"]],
    );
    const owned = await rows(
      this.c,
      "SELECT product_code,business_id,status,expires_at FROM be_entitlements WHERE user_id=?",
      [user["id"]],
    );
    const entitlements = owned.map((grant) => ({
        productId: grant["product_code"],
        businessId:
          grant["business_id"] === null ? null : String(grant["business_id"]),
        status: activeGrant(grant)
          ? "active"
          : grant["status"] === "active"
            ? "expired"
            : grant["status"],
      })),
      mapped: object[] = [],
      selected: Record<string, string> = {};
    for (const m of memberships) {
      const grant = (
        await rows(
          this.c,
          "SELECT status,expires_at FROM be_entitlements WHERE business_id=? AND product_code=? AND status='active' AND expires_at>UTC_TIMESTAMP() LIMIT 1",
          [m["business_id"], m["product_code"]],
        )
      )[0];
      mapped.push({
        productId: m["product_code"],
        businessId: String(m["business_id"]),
        businessName: m["name"],
        role: effectiveRole(m, m),
      });
      if (grant) {
        entitlements.push({
          productId: m["product_code"],
          businessId: String(m["business_id"]),
          status: "active",
        });
        selected[String(m["product_code"])] ??= String(m["business_id"]);
      }
    }
    return {
      status: "authenticated",
      userId: String(user["id"]),
      entitlements,
      memberships: mapped,
      selectedBusinesses: selected,
    };
  }
  // Licensing/tenant authority is separate from technical launch readiness.
  // Mutating product services use authorize(), which also enforces readiness.
  async licensedMembership(
    code: string,
    business: string,
    roles: string[] = [],
  ): Promise<{
    user: RowDataPacket;
    role: string;
    membership: RowDataPacket;
    grantKind?: string;
  }> {
    const user = await this.identity.user(),
      definition = await product(this.c, code);
    const adminScope = await adminTestingScope(
        this.c,
        String(user["id"]),
        business,
      ),
      complimentary = await complimentaryAccess(
        this.c,
        String(user["id"]),
        business,
        code,
      );
    if (adminScope || complimentary) {
      if (!(await availableProducts(this.c)).some((p) => p["code"] === code))
        throw new ApiError(
          403,
          "product_access_denied",
          "Product is not available.",
        );
      if (!definition["enabled"] || definition.lifecycle === "disabled")
        throw new ApiError(
          403,
          "product_access_denied",
          "Product is not available.",
        );
      const member =
        adminScope ??
        (
          await rows(
            this.c,
            "SELECT * FROM be_memberships WHERE user_id=? AND business_id=? AND status='active'",
            [user["id"], business],
          )
        )[0]!;
      const role =
        adminScope ||
        ["main_owner", "co_owner"].includes(String(member["role"]))
          ? "owner"
          : String(member["role"]);
      if (roles.length) requireRole(role, roles);
      return {
        user,
        role,
        membership: { ...member, product_code: code },
        grantKind: adminScope ? "internal_testing" : "complimentary",
      };
    }
    if (
      !definition["enabled"] ||
      definition.lifecycle === "disabled" ||
      !["task-manager", "whatsapp-ai-chatbot"].includes(code)
    )
      throw new ApiError(
        403,
        "product_access_denied",
        "Product workspace access is unavailable.",
      );
    const membership = (
      await rows(
        this.c,
        "SELECT m.*,bp.owner_membership_id FROM be_product_memberships m JOIN be_business_products bp ON bp.business_id=m.business_id AND bp.product_code=m.product_code WHERE m.user_id=? AND m.business_id=? AND m.product_code=? AND m.status='active'",
        [user["id"], business, code],
      )
    )[0];
    const grant = (
      await rows(
        this.c,
        "SELECT id FROM be_entitlements e JOIN be_products p ON p.code=e.product_code WHERE e.business_id=? AND e.product_code=? AND e.status='active' AND e.expires_at>UTC_TIMESTAMP() AND p.enabled=1 LIMIT 1",
        [business, code],
      )
    )[0];
    if (!membership || !grant)
      throw new ApiError(
        403,
        "product_access_denied",
        "Active product access and matching business membership are required.",
      );
    const role = effectiveRole(membership, membership);
    if (roles.length) requireRole(role, roles);
    return { user, role, membership };
  }
  async authorize(
    code: string,
    business: string,
    roles: string[] = [],
  ): Promise<{
    user: RowDataPacket;
    role: string;
    membership: RowDataPacket;
    grantKind?: string;
  }> {
    const access = await this.licensedMembership(code, business, roles);
    if ("grantKind" in access)
      throw new ApiError(
        403,
        "feature_unavailable",
        "Product execution remains closed until its technical release is approved.",
      );
    if (code === "task-manager")
      await requireFeature(
        this.c,
        String(access.user["id"]),
        business,
        "task_manager.access",
      );
    return access;
  }
  async portal() {
    const user = await this.identity.user();
    return {
      ...(await this.catalog()),
      user,
      access: await this.access(user),
      orders: await rows(
        this.c,
        "SELECT id,product_code,amount_minor,currency,status,created_at FROM be_orders WHERE user_id=? ORDER BY id DESC LIMIT 100",
        [user["id"]],
      ),
    };
  }
  async setup(data: Record<string, unknown>) {
    const user = await this.identity.user(),
      code = text(data, "product", 40);
    if (
      !productContract.products.some((p) => p.id === code) ||
      !["task-manager", "whatsapp-ai-chatbot"].includes(code)
    )
      throw new ApiError(
        403,
        "setup_unavailable",
        "This product workspace is not available yet.",
      );
    const definition = await product(this.c, code);
    if (!definition["enabled"] || definition.lifecycle === "disabled")
      throw new ApiError(403, "setup_unavailable", "This product is disabled.");
    const name = text(data, "name", 120),
      type = text(data, "businessType", 80),
      currency = text(data, "currency", 3),
      amount = data["annualAmountMinor"],
      staff = data["staffCount"],
      timezone = text(data, "timezone", 80);
    if (
      !/^[A-Z]{3}$/.test(currency) ||
      typeof amount !== "number" ||
      !Number.isSafeInteger(amount) ||
      amount < 0 ||
      typeof staff !== "number" ||
      !Number.isInteger(staff) ||
      staff < 1 ||
      staff > 100000
    )
      throw new ApiError(
        422,
        "validation_failed",
        "Invalid business settings.",
      );
    try {
      new Intl.DateTimeFormat("en", { timeZone: timezone });
    } catch {
      throw new ApiError(422, "validation_failed", "Select a valid timezone.");
    }
    return transaction(this.c, async () => {
      const grant = (
        await rows(
          this.c,
          "SELECT * FROM be_entitlements WHERE user_id=? AND product_code=? AND business_id IS NULL AND status='active' AND expires_at>UTC_TIMESTAMP() ORDER BY id LIMIT 1 FOR UPDATE",
          [user["id"], code],
        )
      )[0];
      if (!grant)
        throw new ApiError(
          403,
          "setup_not_eligible",
          "An active unallocated entitlement is required.",
        );
      const [b] = await this.c.execute<ResultSetHeader>(
        "INSERT INTO be_businesses(name,business_type,annual_amount_minor,currency,staff_count,timezone) VALUES (?,?,?,?,?,?)",
        [name, type, amount, currency, staff, timezone],
      );
      const business = String(b.insertId);
      const [m] = await this.c.execute<ResultSetHeader>(
        "INSERT INTO be_product_memberships(user_id,business_id,product_code,role) VALUES (?,?,?,'member')",
        [user["id"], business, code],
      );
      await this.c.execute(
        "INSERT INTO be_business_products(business_id,product_code,owner_membership_id) VALUES (?,?,?)",
        [business, code, m.insertId],
      );
      await this.c.execute(
        "UPDATE be_entitlements SET business_id=? WHERE id=?",
        [business, grant["id"]],
      );
      await this.identity.audit(
        "business_created",
        String(user["id"]),
        business,
        code,
      );
      return { businessId: business };
    });
  }
  async settings(code: string, business: string) {
    const access = await this.authorize(code, business),
      result = (
        await rows(this.c, "SELECT * FROM be_businesses WHERE id=?", [business])
      )[0]!;
    const members = await rows(
      this.c,
      "SELECT m.id,m.user_id,u.name,u.email,m.role,m.status,bp.owner_membership_id FROM be_product_memberships m JOIN be_users u ON u.id=m.user_id JOIN be_business_products bp ON bp.business_id=m.business_id AND bp.product_code=m.product_code WHERE m.business_id=? AND m.product_code=?",
      [business, code],
    );
    return {
      ...result,
      role: access.role,
      members: members.map((m) => ({ ...m, role: effectiveRole(m, m) })),
      ...(["owner", "manager"].includes(access.role)
        ? {
            invitations: await rows(
              this.c,
              "SELECT id,email,role,expires_at,accepted_at,revoked_at FROM be_invitations WHERE business_id=? AND product_code=? ORDER BY id DESC LIMIT 100",
              [business, code],
            ),
          }
        : {}),
    };
  }
  async updateSettings(
    code: string,
    business: string,
    data: Record<string, unknown>,
  ) {
    const a = await this.authorize(code, business, ["owner", "manager"]);
    if ("businessType" in data)
      throw new ApiError(
        422,
        "business_type_locked",
        "Request a platform-admin review to change business type.",
      );
    const name = text(data, "name", 120),
      currency = text(data, "currency", 3),
      staff = data["staffCount"],
      amount = data["annualAmountMinor"];
    if (
      !/^[A-Z]{3}$/.test(currency) ||
      typeof staff !== "number" ||
      !Number.isInteger(staff) ||
      staff < 1 ||
      staff > 100000 ||
      typeof amount !== "number" ||
      !Number.isSafeInteger(amount) ||
      amount < 0
    )
      throw new ApiError(
        422,
        "validation_failed",
        "Invalid business settings.",
      );
    await this.c.execute(
      "UPDATE be_businesses SET name=?,staff_count=?,annual_amount_minor=?,currency=? WHERE id=?",
      [name, staff, amount, currency, business],
    );
    await this.identity.audit(
      "business_updated",
      String(a.user["id"]),
      business,
      code,
    );
    return { message: "Business updated." };
  }
  async invite(code: string, business: string, data: Record<string, unknown>) {
    const a = await this.authorize(code, business, ["owner", "manager"]);
    await this.identity.throttle("invitation");
    const email = contactEmail(data["email"]),
      role = text(data, "role", 20);
    invitationRole(a.role, role);
    const token = randomHex();
    const [created] = await this.c.execute<ResultSetHeader>(
      "INSERT INTO be_invitations(business_id,product_code,email,role,inviter_id,token_hash,expires_at) VALUES (?,?,?,?,?,?,?)",
      [
        business,
        code,
        email,
        role,
        a.user["id"],
        digest(token),
        new Date(Date.now() + 86400 * 3 * 1000)
          .toISOString()
          .slice(0, 19)
          .replace("T", " "),
      ],
    );
    const id = String(created.insertId);
    try {
      await sendMail(
        {
          to: email,
          subject: "Blitz Elements team invitation",
          body: this.origin + "/auth/complete?kind=invite&token=" + token,
        },
        randomHex(16),
      );
    } catch (e) {
      await this.c.execute(
        "UPDATE be_invitations SET revoked_at=UTC_TIMESTAMP() WHERE id=?",
        [id],
      );
      throw e;
    }
    await this.identity.audit(
      "invitation_created",
      String(a.user["id"]),
      business,
      code,
      id,
    );
    return { message: "Invitation sent to the mail transport.", id };
  }
  async accept(data: Record<string, unknown>) {
    const user = await this.identity.user(),
      token = text(data, "token", 64);
    return transaction(this.c, async () => {
      const i = (
        await rows(
          this.c,
          "SELECT * FROM be_invitations WHERE token_hash=? FOR UPDATE",
          [digest(token)],
        )
      )[0];
      if (
        !i ||
        i["accepted_at"] ||
        i["revoked_at"] ||
        Date.parse(String(i["expires_at"]) + "Z") <= Date.now() ||
        i["email"] !== user["email"]
      )
        throw new ApiError(
          400,
          "invalid_invitation",
          "Invitation is invalid, expired or belongs to another account.",
        );
      const actor = (
        await rows(
          this.c,
          "SELECT m.*,bp.owner_membership_id FROM be_product_memberships m JOIN be_business_products bp ON bp.business_id=m.business_id AND bp.product_code=m.product_code WHERE m.user_id=? AND m.business_id=? AND m.product_code=? AND m.status='active'",
          [i["inviter_id"], i["business_id"], i["product_code"]],
        )
      )[0];
      if (
        !actor ||
        !(
          await rows(
            this.c,
            "SELECT id FROM be_entitlements WHERE business_id=? AND product_code=? AND status='active' AND expires_at>UTC_TIMESTAMP()",
            [i["business_id"], i["product_code"]],
          )
        ).length
      )
        throw new ApiError(
          403,
          "invitation_unavailable",
          "Invitation can no longer grant access.",
        );
      invitationRole(effectiveRole(actor, actor), String(i["role"]));
      if (
        (
          await rows(
            this.c,
            "SELECT id FROM be_product_memberships WHERE user_id=? AND business_id=? AND product_code=?",
            [user["id"], i["business_id"], i["product_code"]],
          )
        ).length
      )
        throw new ApiError(
          409,
          "membership_exists",
          "Ask the owner to review existing membership.",
        );
      await this.c.execute(
        "INSERT INTO be_product_memberships(user_id,business_id,product_code,role) VALUES (?,?,?,?)",
        [user["id"], i["business_id"], i["product_code"], i["role"]],
      );
      await this.c.execute(
        "UPDATE be_invitations SET accepted_at=UTC_TIMESTAMP() WHERE id=?",
        [i["id"]],
      );
      await this.identity.audit(
        "invitation_accepted",
        String(user["id"]),
        String(i["business_id"]),
        String(i["product_code"]),
      );
      return { message: "Invitation accepted." };
    });
  }
  async revoke(code: string, business: string, id: string) {
    const a = await this.authorize(code, business, ["owner", "manager"]);
    const i = (
      await rows(
        this.c,
        "SELECT role FROM be_invitations WHERE id=? AND business_id=? AND product_code=?",
        [id, business, code],
      )
    )[0];
    if (!i) throw new ApiError(404, "not_found", "Invitation not found.");
    invitationRole(a.role, String(i["role"]));
    await this.c.execute(
      "UPDATE be_invitations SET revoked_at=UTC_TIMESTAMP() WHERE id=?",
      [id],
    );
    return { message: "Invitation revoked." };
  }
  async member(
    code: string,
    business: string,
    id: string,
    data: Record<string, unknown>,
  ) {
    const a = await this.authorize(code, business, ["owner"]);
    return transaction(this.c, async () => {
      const bp = (
        await rows(
          this.c,
          "SELECT * FROM be_business_products WHERE business_id=? AND product_code=? FOR UPDATE",
          [business, code],
        )
      )[0]!;
      if (String(bp["owner_membership_id"]) !== String(a.membership["id"]))
        throw new ApiError(
          409,
          "ownership_changed",
          "Ownership changed. Refresh first.",
        );
      if (String(bp["owner_membership_id"]) === id)
        throw new ApiError(
          409,
          "owner_transfer_required",
          "Transfer ownership before changing this membership.",
        );
      const role = text(data, "role", 20),
        status = text(data, "status", 20);
      if (
        !["manager", "member", "viewer"].includes(role) ||
        !["active", "disabled"].includes(status)
      )
        throw new ApiError(
          422,
          "validation_failed",
          "Invalid membership settings.",
        );
      await this.c.execute(
        "UPDATE be_product_memberships SET role=?,status=? WHERE id=? AND business_id=? AND product_code=?",
        [role, status, id, business, code],
      );
      await this.identity.audit(
        "membership_updated",
        String(a.user["id"]),
        business,
        code,
        id,
      );
      return { message: "Membership updated." };
    });
  }
  async transfer(
    code: string,
    business: string,
    data: Record<string, unknown>,
  ) {
    const a = await this.authorize(code, business, ["owner"]),
      id = text(data, "membershipId", 20);
    return transaction(this.c, async () => {
      const bp = (
        await rows(
          this.c,
          "SELECT * FROM be_business_products WHERE business_id=? AND product_code=? FOR UPDATE",
          [business, code],
        )
      )[0]!;
      if (String(bp["owner_membership_id"]) !== String(a.membership["id"]))
        throw new ApiError(
          409,
          "ownership_changed",
          "Ownership changed. Refresh first.",
        );
      if (
        !(
          await rows(
            this.c,
            "SELECT id FROM be_product_memberships WHERE id=? AND business_id=? AND product_code=? AND status='active'",
            [id, business, code],
          )
        ).length
      )
        throw new ApiError(
          422,
          "invalid_owner",
          "Select an active member of this business/product.",
        );
      await this.c.execute(
        "UPDATE be_business_products SET owner_membership_id=? WHERE business_id=? AND product_code=?",
        [id, business, code],
      );
      await this.identity.audit(
        "ownership_transferred",
        String(a.user["id"]),
        business,
        code,
        id,
      );
      return { message: "Ownership transferred." };
    });
  }
  async typeRequest(
    code: string,
    business: string,
    data: Record<string, unknown>,
  ) {
    const a = await this.authorize(code, business, ["owner"]);
    await this.c.execute(
      "INSERT INTO be_change_requests(business_id,user_id,requested_type) VALUES (?,?,?)",
      [business, a.user["id"], text(data, "businessType", 80)],
    );
    return { message: "Change request submitted." };
  }
  async admin() {
    await this.identity.user(true);
    return {
      requests: await rows(
        this.c,
        "SELECT r.*,b.name FROM be_change_requests r JOIN be_businesses b ON b.id=r.business_id WHERE r.status='pending' ORDER BY r.id LIMIT 100",
      ),
      audit: await rows(
        this.c,
        "SELECT * FROM be_audit_events ORDER BY id DESC LIMIT 100",
      ),
      plans: await rows(this.c, "SELECT * FROM be_plans"),
    };
  }
  async review(id: string, data: Record<string, unknown>) {
    const user = await this.identity.user(true),
      status = text(data, "status", 20);
    if (!["approved", "rejected"].includes(status))
      throw new ApiError(422, "validation_failed", "Invalid review.");
    return transaction(this.c, async () => {
      const r = (
        await rows(
          this.c,
          "SELECT * FROM be_change_requests WHERE id=? AND status='pending' FOR UPDATE",
          [id],
        )
      )[0];
      if (!r) throw new ApiError(404, "not_found", "Request not found.");
      if (status === "approved")
        await this.c.execute(
          "UPDATE be_businesses SET business_type=? WHERE id=?",
          [r["requested_type"], r["business_id"]],
        );
      await this.c.execute(
        "UPDATE be_change_requests SET status=? WHERE id=?",
        [status, id],
      );
      await this.identity.audit(
        "business_type_" + status,
        String(user["id"]),
        String(r["business_id"]),
        null,
        id,
      );
      return { message: "Request reviewed." };
    });
  }
}
