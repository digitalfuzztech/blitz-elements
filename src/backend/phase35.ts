import type {
  PoolConnection,
  RowDataPacket,
  ResultSetHeader,
} from "mysql2/promise";
import { z } from "zod";
import {
  rows,
  permit,
  transaction,
  audit,
  type Actor,
} from "./admin-common.ts";
import { ApiError } from "./http.ts";
import { phase35Ready, availableProducts } from "./access-grants.ts";
import { freshRecoveryAssurance } from "./phase34.ts";
import { allocateNamespace, reserveIdentifier } from "./identifiers.ts";
import { randomHex, passwordHash, digest } from "./crypto.ts";
import { enqueue } from "./mail.ts";
import { PurchaseOnboarding, normalizeLogo } from "./purchase-onboarding.ts";
import { businessIndustries } from "../lib/business-industries.ts";
import { countryCode, internationalPhone } from "../lib/international-phone.ts";
import type { configuration } from "./config.ts";
const metadataSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    industry: z.string().max(60),
    email: z.string().email().or(z.literal("")).optional(),
    country: z.string().length(2),
    phoneCountry: z.string().length(2),
    phone: z.string().max(40),
    address: z.string().trim().max(500),
    image: z.string().max(710000).optional(),
  })
  .strict();
function parse<T>(schema: z.ZodType<T>, data: unknown) {
  const r = schema.safeParse(data);
  if (!r.success)
    throw new ApiError(
      422,
      "validation_failed",
      "Review the submitted fields.",
    );
  return r.data;
}
const denied = () =>
  new ApiError(
    403,
    "forbidden",
    "This operation is not authorized for the selected identity or workspace.",
  );
const one = async (
  c: PoolConnection,
  sql: string,
  args: (string | number | null)[] = [],
) => (await rows(c, sql, args))[0];
export class Phase35 {
  constructor(
    private c: PoolConnection,
    private config: ReturnType<typeof configuration>,
  ) {}
  async ready() {
    if (!(await phase35Ready(this.c)))
      throw new ApiError(
        409,
        "migration_required",
        "Phase 3.5 awaits the approved local migration.",
      );
  }
  async authorize(a: Actor, permission: string, s?: RowDataPacket) {
    await this.ready();
    await permit(this.c, a, permission);
    if (s) freshRecoveryAssurance(s);
  }
  async testing(a: Actor) {
    await this.authorize(a, "platform.testing.manage");
    const workspaces = await rows(
      this.c,
      "SELECT w.*,b.name FROM be_admin_testing_workspaces w JOIN be_businesses b ON b.id=w.business_id WHERE w.admin_user_id=? ORDER BY w.created_at DESC",
      [a.userId],
    );
    return {
      workspaces: workspaces.map((w) => ({
        ...w,
        metadata: JSON.parse(String(w["metadata"])),
      })),
      selection: await one(
        this.c,
        "SELECT s.business_id FROM be_admin_testing_selection s JOIN be_admin_testing_workspaces w ON w.business_id=s.business_id AND w.status='active' WHERE s.admin_user_id=?",
        [a.userId],
      ),
      products: await rows(
        this.c,
        "SELECT p.code,p.name,CASE WHEN fc.lifecycle='disabled' THEN 'disabled' ELSE l.lifecycle END AS lifecycle,false AS executable FROM be_products p JOIN be_product_lifecycle l ON l.product_code=p.code LEFT JOIN be_foundation_catalogue fc ON fc.product_id=p.code WHERE p.enabled=1 ORDER BY p.name",
      ),
      industries: businessIndustries,
      activity: await rows(
        this.c,
        "SELECT action,reason,created_at FROM be_admin_audit WHERE actor_id=? AND target_type='testing_workspace' ORDER BY created_at DESC LIMIT 30",
        [a.userId],
      ),
      accessKind: "internal_testing",
      financial: false,
    };
  }
  async testingWrite(
    a: Actor,
    s: RowDataPacket,
    data: Record<string, unknown>,
    correlation: string,
  ) {
    const action = String(data["action"]);
    await this.authorize(
      a,
      "platform.testing.manage",
      action === "reset" ? s : undefined,
    );
    return transaction(this.c, async () => {
      await one(this.c, "SELECT id FROM be_users WHERE id=? FOR UPDATE", [
        a.userId,
      ]);
      const allowed =
        action === "create"
          ? ["action", "metadata", "requestKey"]
          : action === "edit"
            ? ["action", "businessId", "revision", "metadata"]
            : action === "reset"
              ? ["action", "businessId", "revision", "confirmName"]
              : ["action", "businessId", "revision"];
      if (Object.keys(data).some((k) => !allowed.includes(k))) throw denied();
      let id = String(data["businessId"] ?? ""),
        workspace: RowDataPacket | undefined;
      if (action !== "create") {
        workspace = await one(
          this.c,
          "SELECT w.*,b.name FROM be_admin_testing_workspaces w JOIN be_businesses b ON b.id=w.business_id WHERE w.business_id=? AND w.admin_user_id=? FOR UPDATE",
          [id, a.userId],
        );
        if (!workspace || workspace["status"] !== "active") throw denied();
        if (
          action !== "select" &&
          Number(data["revision"]) !== Number(workspace["revision"])
        )
          throw new ApiError(
            409,
            "revision_conflict",
            "This workspace changed. Reload before continuing.",
          );
      }
      let changed = 0;
      let requestKey = "",
        fingerprint = "";
      if (action === "create") {
        requestKey = parse(z.string().min(16).max(80), data["requestKey"]);
        fingerprint = digest(JSON.stringify(data["metadata"]));
        const prior = await one(
          this.c,
          "SELECT business_id,request_fingerprint FROM be_admin_testing_workspaces WHERE admin_user_id=? AND request_key=?",
          [a.userId, requestKey],
        );
        if (prior) {
          if (prior["request_fingerprint"] !== fingerprint)
            throw new ApiError(
              409,
              "request_conflict",
              "This request key belongs to another workspace submission.",
            );
          return {
            businessId: String(prior["business_id"]),
            reused: true,
            message: "Existing testing workspace preserved.",
          };
        }
      }
      if (action === "create" || action === "edit") {
        const meta = parse(metadataSchema, data["metadata"]);
        if (!businessIndustries.some(([key]) => key === meta.industry))
          throw new ApiError(
            422,
            "invalid_industry",
            "Choose a supported business type.",
          );
        meta.country = countryCode(meta.country);
        if (meta.phone)
          meta.phone = internationalPhone(meta.phone, meta.phoneCountry);
        const image = meta.image
          ? "data:image/png;base64," +
            normalizeLogo(meta.image).toString("base64")
          : undefined;
        const safeMeta = {
          ...meta,
          image:
            image ??
            (workspace
              ? JSON.parse(String(workspace["metadata"])).image
              : undefined),
        };
        if (action === "create") {
          const [created] = await this.c.execute<ResultSetHeader>(
            "INSERT INTO be_businesses(name,business_type,currency,staff_count,timezone) VALUES (?,?,'NPR',1,?)",
            [meta.name, meta.industry, this.config.timezone],
          );
          id = String(created.insertId);
          await allocateNamespace(this.c, id, meta.name);
          await this.c.execute(
            "INSERT INTO be_admin_testing_workspaces(business_id,admin_user_id,industry_key,metadata,request_key,request_fingerprint) VALUES (?,?,?,?,?,?)",
            [
              id,
              a.userId,
              meta.industry,
              JSON.stringify(safeMeta),
              requestKey,
              fingerprint,
            ],
          );
        } else {
          await this.c.execute(
            "UPDATE be_businesses SET name=?,business_type=? WHERE id=?",
            [meta.name, meta.industry, id],
          );
          await this.c.execute(
            "UPDATE be_admin_testing_workspaces SET industry_key=?,metadata=?,revision=revision+1,updated_at=UTC_TIMESTAMP() WHERE business_id=? AND admin_user_id=?",
            [meta.industry, JSON.stringify(safeMeta), id, a.userId],
          );
        }
      } else if (action === "archive") {
        await this.c.execute(
          "UPDATE be_admin_testing_workspaces SET status='archived',revision=revision+1,updated_at=UTC_TIMESTAMP() WHERE business_id=? AND admin_user_id=?",
          [id, a.userId],
        );
      } else if (action === "reset") {
        if (data["confirmName"] !== workspace!["name"]) throw denied();
        const [result] = await this.c.execute<ResultSetHeader>(
          "DELETE FROM be_admin_testing_records WHERE business_id=?",
          [id],
        );
        changed = result.affectedRows;
        await this.c.execute(
          "UPDATE be_admin_testing_workspaces SET revision=revision+1,updated_at=UTC_TIMESTAMP() WHERE business_id=? AND admin_user_id=?",
          [id, a.userId],
        );
      } else if (action !== "select") throw denied();
      if (action !== "archive")
        await this.c.execute(
          "INSERT INTO be_admin_testing_selection(admin_user_id,business_id) VALUES (?,?) ON DUPLICATE KEY UPDATE business_id=VALUES(business_id)",
          [a.userId, id],
        );
      await audit(
        this.c,
        a,
        correlation,
        "testing_workspace_" + action,
        "testing_workspace",
        id,
        "Explicit isolated internal testing operation",
        {},
        { removedTestingRecords: changed },
        id,
      );
      return {
        businessId: id,
        message:
          action === "reset"
            ? `Reset ${changed} isolated testing records. Customer and legacy workspace data were untouched.`
            : "Testing workspace updated.",
      };
    });
  }
  async grants(a: Actor) {
    await this.authorize(a, "platform.complimentary.manage");
    const items = await rows(
      this.c,
      "SELECT g.*,u.name,c.email,b.name AS business_name,q.status AS delivery_status,q.attempts AS delivery_attempts,mr.transport AS delivery_transport,mr.accepted_at FROM be_complimentary_grants g JOIN be_users u ON u.id=g.user_id JOIN be_contacts c ON c.user_id=u.id LEFT JOIN be_businesses b ON b.id=g.business_id LEFT JOIN be_security_outbox q ON q.id=g.outbox_id LEFT JOIN be_phase3_mail_receipts mr ON mr.outbox_id=q.id ORDER BY g.created_at DESC LIMIT 100",
    );
    for (const grant of items)
      grant["products"] = await rows(
        this.c,
        "SELECT p.code,p.name FROM be_complimentary_products gp JOIN be_products p ON p.code=gp.product_code WHERE gp.grant_id=? ORDER BY p.name",
        [grant["id"]],
      );
    return {
      items,
      products: await availableProducts(this.c),
      industries: businessIndustries,
    };
  }
  async grant(
    a: Actor,
    s: RowDataPacket,
    data: Record<string, unknown>,
    correlation: string,
  ) {
    await this.authorize(
      a,
      "platform.complimentary.manage",
      data["action"] !== undefined ||
        data["confirmExisting"] !== undefined ||
        data["businessId"] !== undefined
        ? s
        : undefined,
    );
    if (data["action"] === "status") {
      const input = parse(
        z
          .object({
            action: z.literal("status"),
            id: z.string().regex(/^[a-f0-9]{32}$/),
            status: z.enum(["active", "suspended", "revoked"]),
            justification: z.string().trim().min(20).max(1000),
          })
          .strict(),
        data,
      );
      return transaction(this.c, async () => {
        const g = await one(
          this.c,
          "SELECT * FROM be_complimentary_grants WHERE id=? FOR UPDATE",
          [input.id],
        );
        if (!g || g["status"] === "revoked") throw denied();
        await this.c.execute(
          "UPDATE be_complimentary_grants SET status=?,updated_at=UTC_TIMESTAMP() WHERE id=?",
          [input.status, input.id],
        );
        await this.c.execute(
          "UPDATE be_users SET session_version=session_version+1 WHERE id=?",
          [g["user_id"]],
        );
        await enqueue(
          this.c,
          String(
            (await one(
              this.c,
              "SELECT email FROM be_contacts WHERE user_id=?",
              [g["user_id"]],
            ))!["email"],
          ),
          "Blitz Elements complimentary access update",
          "Your authorized complimentary access changed. Sign in to review your business account. Your password and authenticator are unchanged.",
        );
        await audit(
          this.c,
          a,
          correlation,
          "complimentary_access_" + input.status,
          "complimentary_grant",
          input.id,
          input.justification,
          {},
          { status: input.status },
        );
        return {
          message:
            "Complimentary authorization updated. Existing sessions must refresh authority.",
        };
      });
    }
    const input = parse(
      z
        .object({
          name: z.string().trim().min(2).max(120),
          email: z
            .string()
            .email()
            .max(254)
            .transform((v) => v.toLowerCase()),
          businessName: z.string().trim().max(120).optional(),
          industry: z.string().max(60).optional(),
          phone: z.string().max(40).optional(),
          country: z.string().length(2).optional(),
          phoneCountry: z.string().length(2).optional(),
          scope: z.enum(["selected", "current", "future"]),
          products: z.array(z.string().max(80)).max(100),
          expiresAt: z.string().datetime().nullable(),
          justification: z.string().trim().min(20).max(1000),
          requestKey: z.string().min(16).max(80),
          businessId: z.string().regex(/^\d+$/).optional(),
          confirmExisting: z.boolean().optional(),
        })
        .strict(),
      data,
    );
    if (input.expiresAt && Date.parse(input.expiresAt) <= Date.now())
      throw new ApiError(
        422,
        "invalid_expiry",
        "Choose a future expiration date.",
      );
    if (
      input.industry &&
      !businessIndustries.some(([key]) => key === input.industry)
    )
      throw denied();
    if (input.country) countryCode(input.country);
    const phone = input.phone
      ? internationalPhone(
          input.phone,
          input.phoneCountry ?? input.country ?? "",
        )
      : null;
    const lock = "blitz_comp_" + digest(input.email).slice(0, 40);
    if (
      Number(
        (await one(this.c, "SELECT GET_LOCK(?,5) AS ok", [lock]))?.["ok"],
      ) !== 1
    )
      throw new ApiError(409, "request_busy", "Try again shortly.");
    try {
      return await transaction(this.c, async () => {
        const prior = await one(
          this.c,
          "SELECT id,user_id FROM be_complimentary_grants WHERE actor_id=? AND request_key=? FOR UPDATE",
          [a.userId, input.requestKey],
        );
        if (prior) {
          const target = await one(
            this.c,
            "SELECT email FROM be_users WHERE id=?",
            [prior["user_id"]],
          );
          if (target?.["email"] !== input.email) throw denied();
          return {
            id: prior["id"],
            reused: true,
            message: "Existing invitation/access assignment preserved.",
          };
        }
        let user = await one(
          this.c,
          "SELECT * FROM be_users WHERE email=? FOR UPDATE",
          [input.email],
        );
        if (
          ["admin@blitzelement.com", "products@blitzelement.com"].includes(
            input.email,
          ) ||
          (user &&
            (await one(
              this.c,
              "SELECT user_id FROM be_platform_roles WHERE user_id=? UNION SELECT user_id FROM be_platform_administrators WHERE user_id=?",
              [user["id"], user["id"]],
            )))
        )
          throw denied();
        const available = await availableProducts(this.c),
          requested = [...new Set(input.products)];
        if (
          input.scope === "selected" &&
          (!requested.length ||
            requested.some((p) => !available.some((r) => r["code"] === p)))
        )
          throw new ApiError(
            422,
            "product_unavailable",
            "Select available products only.",
          );
        if (user) {
          if (
            user["status"] !== "active" ||
            input.confirmExisting !== true ||
            !input.businessId ||
            !(await one(
              this.c,
              "SELECT user_id FROM be_contacts WHERE user_id=? AND email=? AND verified_at IS NOT NULL",
              [user["id"], input.email],
            ))
          )
            throw new ApiError(
              409,
              "identity_review_required",
              "An existing identity requires explicit authorization and its owned business. No credentials were changed.",
            );
          if (
            !(await one(
              this.c,
              "SELECT m.id FROM be_memberships m JOIN be_ownership o ON o.business_id=m.business_id AND o.membership_id=m.id JOIN be_business_identity bi ON bi.business_id=m.business_id WHERE m.user_id=? AND m.business_id=? AND m.role='main_owner' AND m.status='active' AND bi.status='active' AND NOT EXISTS(SELECT 1 FROM be_admin_testing_workspaces w WHERE w.business_id=m.business_id)",
              [user["id"], input.businessId],
            ))
          )
            throw denied();
        } else {
          if (input.businessId) throw denied();
          if (
            (await one(
              this.c,
              "SELECT id FROM be_login_identifiers WHERE identifier=?",
              [input.email],
            )) ||
            (await one(
              this.c,
              "SELECT user_id FROM be_contacts WHERE email=?",
              [input.email],
            ))
          )
            throw denied();
          const [created] = await this.c.execute<ResultSetHeader>(
            "INSERT INTO be_users(email,name,password_hash,status) VALUES (?,?,'!restricted-onboarding','pending')",
            [input.email, input.name],
          );
          user = {
            id: String(created.insertId),
            status: "pending",
          } as RowDataPacket;
          await this.c.execute(
            "INSERT INTO be_contacts(user_id,email,phone) VALUES (?,?,?)",
            [user["id"], input.email, phone],
          );
          await reserveIdentifier(
            this.c,
            String(user["id"]),
            "email",
            input.email,
          );
          await this.c.execute(
            "INSERT INTO be_pending_owners(user_id) VALUES (?)",
            [user["id"]],
          );
        }
        const id = randomHex(16),
          expiry = input.expiresAt ? new Date(input.expiresAt) : null;
        await this.c.execute(
          "INSERT INTO be_complimentary_grants(id,user_id,business_id,scope,expires_at,actor_id,request_key,justification,intended_business_name,intended_industry) VALUES (?,?,?,?,?,?,?,?,?,?)",
          [
            id,
            user["id"],
            input.businessId ?? null,
            input.scope,
            expiry,
            a.userId,
            input.requestKey,
            input.justification,
            input.businessName ?? null,
            input.industry ?? null,
          ],
        );
        const chosen =
          input.scope === "selected"
            ? requested
            : input.scope === "current"
              ? available.map((p) => String(p["code"]))
              : [];
        for (const product of chosen)
          await this.c.execute(
            "INSERT INTO be_complimentary_products(grant_id,product_code) VALUES (?,?)",
            [id, product],
          );
        if (user["status"] === "pending") {
          const credential = randomHex(18),
            verification = randomHex(),
            time = Math.floor(Date.now() / 1000);
          await this.c.execute(
            "INSERT INTO be_purchase_onboarding(user_id,order_id,complimentary_grant_id,credential_hash,credential_expires_at,verification_hash,verification_expires_at,draft) VALUES (?,NULL,?,?,?,?,?,?)",
            [
              user["id"],
              id,
              await passwordHash(credential),
              time + 86400,
              digest(verification),
              time + 1800,
              JSON.stringify({
                name: input.businessName ?? "",
                industry: input.industry ?? "",
                country: input.country ?? "NP",
                businessPhone: phone ?? "",
                phoneCountry: input.phoneCountry ?? input.country ?? "NP",
              }),
            ],
          );
          await new PurchaseOnboarding(this.c, this.config).registrationMail(
            String(user["id"]),
            credential,
            verification,
          );
          await this.c.execute(
            "UPDATE be_complimentary_grants SET outbox_id=(SELECT outbox_id FROM be_purchase_onboarding WHERE user_id=?) WHERE id=?",
            [user["id"], id],
          );
        } else {
          const mailId = await enqueue(
            this.c,
            input.email,
            "Blitz Elements complimentary business access",
            `Complimentary access was authorized for your existing business. Scope: ${input.scope}. Validity: ${input.expiresAt ?? "until revoked"}. Your password and authenticator are unchanged. Review: ${this.config.origin}/business`,
          );
          await this.c.execute(
            "UPDATE be_complimentary_grants SET outbox_id=? WHERE id=?",
            [mailId, id],
          );
        }
        await audit(
          this.c,
          a,
          correlation,
          "complimentary_access_created",
          "complimentary_grant",
          id,
          input.justification,
          {},
          {
            recipient: input.email,
            scope: input.scope,
            products: chosen,
            expiresAt: input.expiresAt,
            businessId: input.businessId ?? null,
          },
        );
        return {
          id,
          reused: false,
          message:
            "Customer invitation or access notification queued. Delivery status is tracked separately.",
        };
      });
    } finally {
      await this.c.query("SELECT RELEASE_LOCK(?)", [lock]);
    }
  }
}
