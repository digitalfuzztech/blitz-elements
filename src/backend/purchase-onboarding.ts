import type {
  PoolConnection,
  ResultSetHeader,
  RowDataPacket,
} from "mysql2/promise";
import { z } from "zod";
import { PNG } from "pngjs";
import { ApiError } from "./http.ts";
import {
  rows,
  transaction,
  retryTransaction,
  permit,
  listing,
  type Actor,
} from "./admin-common.ts";
import { configuration, type Environment } from "./config.ts";
import { randomHex, digest, passwordHash } from "./crypto.ts";
import { enqueue } from "./mail.ts";
import { centralPassword, contactEmail } from "./validation.ts";
import { allocateNamespace, reserveIdentifier } from "./identifiers.ts";
import { applyPaymentInTransaction } from "./payments.ts";
import { businessIndustries } from "../lib/business-industries.ts";
import {
  phase3MailMode,
  developmentDeliveryTransport,
} from "./phase3-mail-policy.ts";
import { internationalPhone, countryCode } from "../lib/international-phone.ts";
import { nonChargingCheckout } from "./checkout-provider.ts";
import { phase3FixtureDatabases } from "./development-policy.ts";
import { phase35Ready } from "./access-grants.ts";

type Config = ReturnType<typeof configuration>;
type Session = RowDataPacket & { role: string };
const now = () => Math.floor(Date.now() / 1000);
function deliveryDetails(row: RowDataPacket) {
  return {
    transport: row["transport"] ?? null,
    state:
      row["accepted_at"] || row["status"] === "delivered"
        ? row["transport"] === "smtp" && row["accepted_at"]
          ? "smtp_accepted"
          : row["transport"] === "spool"
            ? "local_capture"
            : "delivery_recorded"
        : row["status"] === "expired" || Number(row["expires_at"]) <= now()
          ? "permanently_failed"
          : row["status"] === "processing"
            ? "processing"
            : Number(row["attempts"]) > 0
              ? "retry_pending"
              : "queued",
  };
}
export const temporaryPasswordLifetime = 86400;
export function onboardingCredentialValid(
  record: Record<string, unknown>,
  at = now(),
) {
  return (
    !record["password_set_at"] &&
    !record["credential_used_at"] &&
    Number(record["credential_expires_at"]) > at
  );
}
const one = async (
  c: PoolConnection,
  sql: string,
  args: (string | number | null)[] = [],
) => (await rows(c, sql, args))[0];
const unavailable = () =>
  new ApiError(
    403,
    "purchase_unavailable",
    "This purchase cannot be completed. Sign in to your own account or contact support.",
  );
export function phase3Enabled(config: Config, env: Environment = process.env) {
  return (
    !config.production &&
    ((config.mode === "test" &&
      config.isolatedMigrationTest &&
      phase3FixtureDatabases.includes(config.database) &&
      env["BLITZ_PHASE3_TEST_AUTHORIZED"] === "1" &&
      env["BLITZ_PHASE3_MOCK_ENABLED"] === "1") ||
      (config.mode === "development" &&
        config.developmentCheckout &&
        config.localXampp &&
        config.database === "blitz-new-dev-testing")) &&
    config.connection.host === "127.0.0.1" &&
    config.connection.port === 3306 &&
    ["localhost", "127.0.0.1"].includes(new URL(config.origin).hostname) &&
    phase3MailMode(env) !== null
  );
}
export function requirePhase3(config: Config) {
  if (!phase3Enabled(config))
    throw new ApiError(404, "not_found", "Endpoint not available.");
}
export function onboardingPassword(data: Record<string, unknown>) {
  const password = centralPassword(data);
  if (
    [...password].length < 12 ||
    data["passwordConfirmation"] !== password ||
    !/[A-Z]/.test(password) ||
    !/[a-z]/.test(password) ||
    !/[0-9]/.test(password) ||
    !/[\p{P}\p{S}]/u.test(password)
  )
    throw new ApiError(
      422,
      "invalid_password",
      "Use 12–1024 bytes with uppercase, lowercase, a number and a symbol, and matching confirmation.",
    );
  return password;
}
export function normalizeLogo(value: unknown) {
  try {
    if (
      typeof value !== "string" ||
      value.length > 710000 ||
      !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
    )
      throw Error();
    const input = Buffer.from(value.slice(22), "base64");
    if (
      input.length < 33 ||
      input.length > 524288 ||
      input.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
      input.subarray(12, 16).toString() !== "IHDR"
    )
      throw Error();
    const width = input.readUInt32BE(16),
      height = input.readUInt32BE(20);
    if (width < 1 || height < 1 || width > 1024 || height > 1024) throw Error();
    const image = PNG.sync.read(input, { checkCRC: true });
    const output = PNG.sync.write({
      width: image.width,
      height: image.height,
      data: image.data,
    } as PNG);
    if (output.length > 524288) throw Error();
    return output;
  } catch {
    throw new ApiError(
      422,
      "invalid_logo",
      "Use a valid PNG logo, up to 512 KB and 1024 × 1024 pixels.",
    );
  }
}
const checkoutSchema = z
  .object({
    planId: z.string().regex(/^\d+$/),
    requestKey: z.string().min(16).max(80),
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254),
    phone: z.string().trim().min(6).max(40),
    phoneCountry: z.string().length(2),
    productCode: z.string().max(80).optional(),
    billingAddress: z.string().trim().min(5).max(500),
    country: z.string().trim().min(2).max(80),
    terms: z.literal(true),
    businessId: z.string().regex(/^\d+$/).optional(),
  })
  .strict();
const draftSchema = z
  .object({
    name: z.string().trim().max(120).optional(),
    industry: z.string().max(60).optional(),
    address: z.string().trim().max(500).optional(),
    businessEmail: z.string().trim().max(254).optional(),
    businessPhone: z.string().trim().max(40).optional(),
    country: z.string().max(2).optional(),
    phoneCountry: z.string().max(2).optional(),
    customIndustry: z.string().trim().max(80).optional(),
  })
  .strict();
const completeSchema = draftSchema
  .required({
    name: true,
    industry: true,
    address: true,
    businessEmail: true,
    businessPhone: true,
  })
  .extend({
    name: z.string().trim().min(2).max(120),
    address: z.string().trim().min(5).max(500),
    businessEmail: z.string().email().max(254),
    businessPhone: z.string().trim().min(6).max(40),
  })
  .strict();
function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success)
    throw new ApiError(422, "validation_failed", "Check the submitted fields.");
  return result.data;
}
export class PurchaseOnboarding {
  private c: PoolConnection;
  private config: Config;
  constructor(c: PoolConnection, config: Config) {
    this.c = c;
    this.config = config;
  }
  async audit(
    event: string,
    user: string | null,
    resource: string,
    business: string | null = null,
  ) {
    await this.c.execute(
      "INSERT INTO be_audit_events(event,actor_id,resource_id,business_id) VALUES (?,?,?,?)",
      [event, user, resource, business],
    );
  }
  private async enqueue(to: string, subject: string, body: string) {
    const transport = this.config.production
      ? "smtp"
      : developmentDeliveryTransport(to);
    if (!transport)
      throw new ApiError(
        422,
        "delivery_unavailable",
        "Development email transport is unavailable. Contact the local operator.",
      );
    const id = await enqueue(this.c, to, subject, body);
    await this.c.execute(
      "INSERT INTO be_phase3_mail_receipts(outbox_id,transport) VALUES (?,?) ON DUPLICATE KEY UPDATE outbox_id=VALUES(outbox_id)",
      [id, transport],
    );
    return id;
  }
  async plans() {
    requirePhase3(this.config);
    const plans = await rows(
      this.c,
      "SELECT p.id,p.product_code,p.name AS plan_name,p.amount_minor,p.currency,p.duration_days,pr.name AS product_name,s.active_feature_set_id,s.interval_unit,s.interval_count,mp.label FROM be_mock_plan_policy mp JOIN be_plans p ON p.id=mp.plan_id JOIN be_products pr ON pr.code=p.product_code JOIN be_product_lifecycle l ON l.product_code=p.product_code JOIN be_plan_settings s ON s.plan_id=p.id JOIN be_plan_feature_sets fs ON fs.id=s.active_feature_set_id AND fs.plan_id=p.id WHERE mp.enabled=1 AND p.enabled=1 AND pr.enabled=1 AND l.lifecycle<>'disabled' AND s.availability='available' AND fs.status='published' ORDER BY p.id",
    );
    const result: Record<string, unknown>[] = [];
    for (const p of plans) {
      if (
        p["currency"] !== "NPR" ||
        !Number.isSafeInteger(Number(p["amount_minor"])) ||
        Number(p["amount_minor"]) < 0 ||
        Number(p["duration_days"]) < 1 ||
        Number(p["duration_days"]) > 3660
      )
        continue;
      result.push({
        ...p,
        amount_minor: Number(p["amount_minor"]),
        duration_days: Number(p["duration_days"]),
        expected_expiry: new Date(
          Date.now() + 86400000 * Number(p["duration_days"]),
        ).toISOString(),
        features: (
          await rows(
            this.c,
            "SELECT feature_code FROM be_plan_features WHERE feature_set_id=? ORDER BY feature_code",
            [p["active_feature_set_id"]],
          )
        ).map((f) => f["feature_code"]),
        limits: await rows(
          this.c,
          "SELECT limit_code,limit_state,limit_value FROM be_plan_limits WHERE feature_set_id=? ORDER BY limit_code",
          [p["active_feature_set_id"]],
        ),
        mock: true,
        operational: false,
      });
    }
    return { plans: result, mock: true };
  }
  async checkout(
    data: Record<string, unknown>,
    browserKey: string,
    actor: Session | null,
  ) {
    if (actor?.["platform_role"]) throw unavailable();
    const input = parse(checkoutSchema, data),
      email = contactEmail(input.email);
    if (actor && actor["email"] !== email) throw unavailable();
    const plan = (await this.plans()).plans.find(
      (p) => String(p["id"]) === input.planId,
    );
    if (
      !plan ||
      (input.productCode && plan["product_code"] !== input.productCode)
    )
      throw unavailable();
    if (input.phoneCountry) {
      try {
        input.country = countryCode(input.country);
        input.phone = internationalPhone(input.phone, input.phoneCountry);
      } catch {
        throw new ApiError(
          422,
          "invalid_phone",
          "Choose a country and enter a valid Phone number with its dialing code.",
        );
      }
    }
    const snapshot = JSON.stringify(plan);
    return retryTransaction(this.c, async () => {
      const previous = await one(
        this.c,
        "SELECT * FROM be_mock_checkouts WHERE browser_key=? AND request_key=? FOR UPDATE",
        [browserKey, input.requestKey],
      );
      if (previous) {
        if (
          previous["email"] !== email ||
          String(previous["plan_id"]) !== input.planId ||
          previous["customer_name"] !== input.name ||
          previous["phone"] !== input.phone ||
          previous["billing_address"] !== input.billingAddress ||
          previous["country"] !== input.country ||
          (JSON.parse(String(previous["snapshot"])).businessId ?? null) !==
            (input.businessId ?? null)
        )
          throw new ApiError(
            409,
            "request_conflict",
            "This checkout request was already used.",
          );
        return this.order(String(previous["id"]), browserKey);
      }
      const id = randomHex(16);
      if (
        input.businessId &&
        (!actor ||
          actor.role !== "main_owner" ||
          !(await one(
            this.c,
            "SELECT m.id FROM be_memberships m JOIN be_ownership o ON o.business_id=m.business_id AND o.membership_id=m.id JOIN be_business_identity bi ON bi.business_id=m.business_id WHERE m.user_id=? AND m.business_id=? AND m.status='active' AND bi.status='active'",
            [String(actor["user_id"]), input.businessId],
          )))
      )
        throw unavailable();
      await this.c.execute(
        "INSERT INTO be_mock_checkouts(id,browser_key,request_key,email,customer_name,phone,billing_address,country,terms_version,plan_id,snapshot,authenticated_user_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        [
          id,
          browserKey,
          input.requestKey,
          email,
          input.name,
          input.phone,
          input.billingAddress,
          input.country,
          "development-2026-12",
          input.planId,
          JSON.stringify({
            ...JSON.parse(snapshot),
            businessId: input.businessId ?? null,
          }),
          actor ? String(actor["user_id"]) : null,
        ],
      );
      await this.audit(
        "mock_checkout_created",
        actor ? String(actor["user_id"]) : null,
        id,
      );
      return this.order(id, browserKey);
    });
  }
  async order(id: string, browserKey: string) {
    requirePhase3(this.config);
    const record = await one(
      this.c,
      "SELECT id,status,snapshot,created_at,order_id,email FROM be_mock_checkouts WHERE id=? AND browser_key=?",
      [id, browserKey],
    );
    if (!record)
      throw new ApiError(
        404,
        "not_found",
        "Checkout not found in this browser.",
      );
    const snapshot = JSON.parse(String(record["snapshot"]));
    const grant = record["order_id"]
      ? await one(
          this.c,
          "SELECT expires_at FROM be_entitlements WHERE order_id=?",
          [record["order_id"]],
        )
      : undefined;
    // Append-only communication audit records bind each checkout to its own
    // outbox job, including returning pending subscribers with earlier purchases.
    const communication = record["order_id"]
      ? await one(
          this.c,
          "SELECT a.event,a.resource_id FROM be_audit_events a JOIN be_orders o ON o.user_id=a.actor_id WHERE o.id=? AND a.event IN ('checkout_registration_email_queued','checkout_confirmation_email_queued') AND LEFT(a.resource_id,33)=? ORDER BY a.id DESC LIMIT 1",
          [record["order_id"], id + "/"],
        )
      : undefined;
    const delivery = communication
      ? await one(
          this.c,
          "SELECT q.status,q.attempts,q.expires_at,r.transport,r.accepted_at FROM be_security_outbox q LEFT JOIN be_phase3_mail_receipts r ON r.outbox_id=q.id WHERE q.id=?",
          [String(communication["resource_id"]).slice(33)],
        )
      : record["order_id"]
        ? await one(
            this.c,
            "SELECT q.status,q.attempts,q.expires_at,r.transport,r.accepted_at FROM be_purchase_onboarding p JOIN be_security_outbox q ON q.id=p.outbox_id LEFT JOIN be_phase3_mail_receipts r ON r.outbox_id=q.id WHERE p.order_id=?",
            [record["order_id"]],
          )
        : null;
    const mailEvents = record["order_id"]
      ? await rows(
          this.c,
          "SELECT a.event,q.status,q.attempts,q.expires_at,r.transport,r.accepted_at FROM be_audit_events a JOIN be_security_outbox q ON BINARY q.id=BINARY SUBSTRING(a.resource_id,34) LEFT JOIN be_phase3_mail_receipts r ON r.outbox_id=q.id WHERE a.actor_id=(SELECT user_id FROM be_orders WHERE id=?) AND LEFT(a.resource_id,33)=? AND a.event IN ('checkout_registration_email_queued','checkout_confirmation_email_queued') ORDER BY a.id DESC LIMIT 20",
          [record["order_id"], id + "/"],
        )
      : [];
    const kinds = new Set<string>();
    const communications = mailEvents.flatMap((row) => {
      const kind =
        row["event"] === "checkout_registration_email_queued"
          ? "registration"
          : "confirmation";
      if (kinds.has(kind)) return [];
      kinds.add(kind);
      return [{ kind, ...deliveryDetails(row) }];
    });
    return {
      email: record["email"],
      emailKind:
        communication?.["event"] === "checkout_confirmation_email_queued"
          ? "confirmation"
          : "registration",
      delivery: delivery ? deliveryDetails(delivery) : null,
      communications,
      expectedExpiry:
        grant?.["expires_at"] ??
        snapshot.expected_expiry ??
        new Date(
          Date.now() + 86400000 * Number(snapshot.duration_days),
        ).toISOString(),
      id: record["id"],
      status: record["status"],
      snapshot,
      createdAt: record["created_at"],
      mock: true,
    };
  }
  async revise(data: Record<string, unknown>, browserKey: string) {
    requirePhase3(this.config);
    if (!(await phase35Ready(this.c)))
      throw new ApiError(
        409,
        "migration_required",
        "Checkout revision awaits the approved Phase 3.5 migration.",
      );
    const input = parse(
      z.object({ checkoutId: z.string().regex(/^[a-f0-9]{32}$/) }).strict(),
      data,
    );
    return transaction(this.c, async () => {
      const quote = await one(
        this.c,
        "SELECT status FROM be_mock_checkouts WHERE id=? AND browser_key=? FOR UPDATE",
        [input.checkoutId, browserKey],
      );
      if (!quote) throw unavailable();
      if (quote["status"] === "paid")
        throw new ApiError(
          409,
          "already_completed",
          "Completed orders cannot be edited.",
        );
      await this.c.execute(
        "INSERT IGNORE INTO be_mock_checkout_revisions(checkout_id) VALUES (?)",
        [input.checkoutId],
      );
      await this.c.execute(
        "UPDATE be_mock_checkouts SET status='cancelled' WHERE id=?",
        [input.checkoutId],
      );
      return {
        message:
          "Previous unpaid quote closed. Review your details before continuing.",
      };
    });
  }
  async resend(data: Record<string, unknown>, browserKey: string) {
    requirePhase3(this.config);
    if (!(await phase35Ready(this.c))) throw unavailable();
    const input = parse(
      z.object({ checkoutId: z.string().regex(/^[a-f0-9]{32}$/) }).strict(),
      data,
    );
    return transaction(this.c, async () => {
      const quote = await one(
        this.c,
        "SELECT * FROM be_mock_checkouts WHERE id=? AND browser_key=? AND status='paid' FOR UPDATE",
        [input.checkoutId, browserKey],
      );
      if (!quote) throw unavailable();
      const last = await one(
        this.c,
        "SELECT issued_at FROM be_checkout_delivery_resends WHERE checkout_id=?",
        [input.checkoutId],
      );
      if (last && now() - Number(last["issued_at"]) < 60)
        throw new ApiError(
          429,
          "resend_cooldown",
          "Wait before requesting another message.",
        );
      const order = await one(
        this.c,
        "SELECT user_id FROM be_orders WHERE id=? AND status='paid'",
        [quote["order_id"]],
      );
      if (!order) throw unavailable();
      const setup = await one(
        this.c,
        "SELECT * FROM be_purchase_onboarding WHERE user_id=? FOR UPDATE",
        [order["user_id"]],
      );
      let registration: string | null = null;
      if (setup && !setup["password_set_at"]) {
        const locked = await this.validPurchase(String(order["user_id"]), true);
        registration = await this.renewRegistration(
          String(order["user_id"]),
          locked,
        );
        if (!registration)
          throw new ApiError(
            429,
            "resend_cooldown",
            "Wait before requesting another message.",
          );
      }
      await this.c.execute(
        "INSERT INTO be_checkout_delivery_resends(checkout_id,issued_at) VALUES (?,?) ON DUPLICATE KEY UPDATE issued_at=VALUES(issued_at)",
        [input.checkoutId, now()],
      );
      const outbox = await this.confirmationMail(
        quote,
        String(order["user_id"]),
      );
      if (
        registration &&
        String(setup?.["order_id"]) !== String(quote["order_id"])
      )
        await this.audit(
          "checkout_registration_email_queued",
          String(order["user_id"]),
          input.checkoutId + "/" + registration,
        );
      return {
        message: registration
          ? "Purchase confirmation and fresh account verification/setup instructions queued. Your original purchase is unchanged."
          : "Purchase confirmation queued. Your password, MFA and business setup are unchanged.",
        outboxIds: registration ? [outbox, registration] : [outbox],
      };
    });
  }
  async payment(
    data: Record<string, unknown>,
    browserKey: string,
    actor: Session | null,
  ) {
    requirePhase3(this.config);
    const input = parse(
      z
        .object({
          checkoutId: z.string().regex(/^[a-f0-9]{32}$/),
          requestKey: z.string().min(16).max(80),
          outcome: z.enum(["success", "failed", "cancelled", "pending"]),
        })
        .strict(),
      data,
    );
    const preview = await one(
      this.c,
      "SELECT email FROM be_mock_checkouts WHERE id=? AND browser_key=?",
      [input.checkoutId, browserKey],
    );
    if (!preview)
      throw new ApiError(
        404,
        "not_found",
        "Checkout not found in this browser.",
      );
    const lock =
      "be_mock_email_" + digest(String(preview["email"])).slice(0, 40);
    const acquired = await one(this.c, "SELECT GET_LOCK(?,5) AS ok", [lock]);
    if (Number(acquired?.["ok"]) !== 1)
      throw new ApiError(409, "checkout_busy", "Try again shortly.");
    try {
      return await transaction(this.c, async () => {
        const checkout = (await one(
          this.c,
          "SELECT * FROM be_mock_checkouts WHERE id=? AND browser_key=? FOR UPDATE",
          [input.checkoutId, browserKey],
        ))!;
        if (
          (await phase35Ready(this.c)) &&
          (await one(
            this.c,
            "SELECT checkout_id FROM be_mock_checkout_revisions WHERE checkout_id=?",
            [input.checkoutId],
          ))
        )
          throw new ApiError(
            409,
            "checkout_superseded",
            "This quote was replaced. Continue from the corrected checkout.",
          );
        const attempt = await one(
          this.c,
          "SELECT outcome FROM be_mock_payment_attempts WHERE checkout_id=? AND request_key=?",
          [input.checkoutId, input.requestKey],
        );
        if (attempt && attempt["outcome"] !== input.outcome)
          throw new ApiError(
            409,
            "request_conflict",
            "Payment request already used.",
          );
        if (checkout["status"] === "paid") {
          if (input.outcome !== "success")
            throw new ApiError(
              409,
              "payment_state_conflict",
              "A completed mock purchase cannot be cancelled here.",
            );
          return this.order(input.checkoutId, browserKey);
        }
        if (
          Date.parse(String(checkout["created_at"]) + "Z") + 1800000 <=
          Date.now()
        )
          throw new ApiError(
            410,
            "checkout_expired",
            "This unpaid quote has expired. Choose a plan again; no payment was taken.",
          );
        if (attempt) return this.order(input.checkoutId, browserKey);
        const provider = nonChargingCheckout(this.config);
        const { reference } = provider.confirm(input.outcome);
        await this.c.execute(
          "INSERT INTO be_mock_payment_attempts(id,checkout_id,request_key,outcome,transaction_reference) VALUES (?,?,?,?,?)",
          [
            randomHex(16),
            input.checkoutId,
            input.requestKey,
            input.outcome,
            reference,
          ],
        );
        if (input.outcome !== "success") {
          await this.c.execute(
            "UPDATE be_mock_checkouts SET status=? WHERE id=?",
            [input.outcome, input.checkoutId],
          );
          await this.audit(
            "mock_payment_" + input.outcome,
            null,
            input.checkoutId,
          );
          return this.order(input.checkoutId, browserKey);
        }
        // Availability is rechecked at confirmation; price/features use the immutable quote.
        if (
          !(await one(
            this.c,
            "SELECT p.id FROM be_mock_plan_policy mp JOIN be_plans p ON p.id=mp.plan_id JOIN be_products pr ON pr.code=p.product_code JOIN be_product_lifecycle l ON l.product_code=p.product_code JOIN be_plan_settings s ON s.plan_id=p.id JOIN be_plan_feature_sets fs ON fs.id=s.active_feature_set_id AND fs.plan_id=p.id WHERE p.id=? AND mp.enabled=1 AND p.enabled=1 AND pr.enabled=1 AND l.lifecycle<>'disabled' AND s.availability='available' AND fs.status='published' FOR UPDATE",
            [checkout["plan_id"]],
          ))
        )
          throw unavailable();
        const snapshot = JSON.parse(String(checkout["snapshot"])) as Record<
          string,
          unknown
        >;
        const email = String(checkout["email"]);
        let user = await one(
          this.c,
          "SELECT * FROM be_users WHERE email=? FOR UPDATE",
          [email],
        );
        const reserved = [
          "admin@blitzelement.com",
          "products@blitzelement.com",
        ].includes(email);
        if (
          reserved ||
          (user &&
            (await one(
              this.c,
              "SELECT user_id FROM be_platform_roles WHERE user_id=?",
              [user["id"]],
            )))
        )
          throw unavailable();
        if (
          user &&
          user["status"] !== "pending" &&
          (!actor ||
            String(actor["user_id"]) !== String(user["id"]) ||
            String(checkout["authenticated_user_id"]) !== String(user["id"]))
        )
          throw unavailable();
        if (user && !["pending", "active"].includes(String(user["status"])))
          throw unavailable();
        if (!user) {
          const [created] = await this.c.execute<ResultSetHeader>(
            "INSERT INTO be_users(email,name,password_hash) VALUES (?,?,'!restricted-onboarding')",
            [email, checkout["customer_name"]],
          );
          const userId = String(created.insertId);
          await this.c.execute(
            "INSERT INTO be_contacts(user_id,email,phone) VALUES (?,?,?)",
            [userId, email, checkout["phone"]],
          );
          await reserveIdentifier(this.c, userId, "email", email);
          await this.c.execute(
            "INSERT INTO be_pending_owners(user_id) VALUES (?)",
            [userId],
          );
          user = (await one(this.c, "SELECT * FROM be_users WHERE id=?", [
            userId,
          ]))!;
        }
        const userId = String(user["id"]);
        const contact = await one(
          this.c,
          "SELECT email FROM be_contacts WHERE user_id=?",
          [userId],
        );
        if (contact && contact["email"] !== email) throw unavailable();
        if (!contact)
          await this.c.execute(
            "INSERT INTO be_contacts(user_id,email,phone) VALUES (?,?,?)",
            [userId, email, checkout["phone"]],
          );
        const identifier = await one(
          this.c,
          "SELECT id FROM be_login_identifiers WHERE identifier=? AND user_id=? AND kind='email' AND status='active'",
          [email, userId],
        );
        if (!identifier)
          await reserveIdentifier(this.c, userId, "email", email);
        const memberships = await rows(
          this.c,
          "SELECT m.id,m.business_id FROM be_memberships m JOIN be_ownership o ON o.membership_id=m.id JOIN be_business_identity bi ON bi.business_id=m.business_id WHERE m.user_id=? AND m.status='active' AND bi.status='active' FOR UPDATE",
          [userId],
        );
        let business: string | null = null;
        if (memberships.length) {
          const owned = memberships.find(
            (m) => String(m["business_id"]) === String(snapshot["businessId"]),
          );
          if (!owned || !actor || String(actor["user_id"]) !== userId)
            throw unavailable();
          business = String(owned["business_id"]);
          // An additional product needs its product-specific ownership allocation.
          const existing = await one(
            this.c,
            "SELECT business_id FROM be_business_products WHERE business_id=? AND product_code=?",
            [business, String(snapshot["product_code"])],
          );
          if (!existing) {
            const [m] = await this.c.execute<ResultSetHeader>(
              "INSERT INTO be_product_memberships(user_id,business_id,product_code,role) VALUES (?,?,?,'member')",
              [userId, business, String(snapshot["product_code"])],
            );
            await this.c.execute(
              "INSERT INTO be_business_products(business_id,product_code,owner_membership_id) VALUES (?,?,?)",
              [business, String(snapshot["product_code"]), m.insertId],
            );
          }
        } else if (
          await one(
            this.c,
            "SELECT id FROM be_memberships WHERE user_id=? LIMIT 1",
            [userId],
          )
        )
          throw unavailable();
        const [order] = await this.c.execute<ResultSetHeader>(
          "INSERT INTO be_orders(user_id,plan_id,product_code,business_id,amount_minor,currency,duration_days,request_key) VALUES (?,?,?,?,?,?,?,?)",
          [
            userId,
            checkout["plan_id"],
            String(snapshot["product_code"]),
            business,
            Number(snapshot["amount_minor"]),
            String(snapshot["currency"]),
            Number(snapshot["duration_days"]),
            input.checkoutId,
          ],
        );
        const orderId = String(order.insertId),
          providerReference = "mock-session-" + input.checkoutId;
        await this.c.execute(
          "INSERT INTO be_payments(order_id,provider,provider_reference) VALUES (?,?,?)",
          [orderId, provider.id, providerReference],
        );
        await this.c.execute(
          "INSERT INTO be_order_feature_sets(order_id,feature_set_id) VALUES (?,?)",
          [orderId, String(snapshot["active_feature_set_id"])],
        );
        await applyPaymentInTransaction(
          this.c,
          {
            id: orderId,
            provider_reference: providerReference,
          } as RowDataPacket,
          {
            pidx: providerReference,
            status: "Completed",
            total_amount: snapshot["amount_minor"],
            transaction_id: reference,
          },
        );
        await this.c.execute(
          "UPDATE be_mock_checkouts SET status='paid',order_id=? WHERE id=?",
          [orderId, input.checkoutId],
        );
        const registration = await one(
          this.c,
          "SELECT user_id FROM be_purchase_onboarding WHERE user_id=?",
          [userId],
        );
        if (!registration && !memberships.length) {
          const existingActive = user["status"] === "active";
          const verification = randomHex(),
            credential = randomHex(18);
          await this.c.execute(
            "INSERT INTO be_purchase_onboarding(user_id,order_id,credential_hash,credential_expires_at,verification_hash,verification_expires_at) VALUES (?,?,?,?,?,?)",
            [
              userId,
              orderId,
              existingActive
                ? "!existing-permanent-password"
                : await passwordHash(credential),
              now() + temporaryPasswordLifetime,
              digest(verification),
              now() + 1800,
            ],
          );
          await this.c.execute(
            "INSERT IGNORE INTO be_pending_owners(user_id) VALUES (?)",
            [userId],
          );
          if (existingActive) {
            // An authenticated, verified existing identity keeps its durable
            // password, MFA and recovery records. No bootstrap credential is issued.
            const outbox = await this.enqueue(
              email,
              "Blitz Elements onboarding continuation",
              `DEVELOPMENT ONLY — no funds transferred.\nPurchase ${input.checkoutId}\n${snapshot["product_name"]} · ${snapshot["plan_name"]}\nContinue with your existing permanent password and authenticator: ${this.config.origin}/onboarding`,
            );
            await this.audit(
              "checkout_confirmation_email_queued",
              userId,
              input.checkoutId + "/" + outbox,
            );
            await this.c.execute(
              "UPDATE be_purchase_onboarding SET password_set_at=UTC_TIMESTAMP(),credential_expires_at=0,credential_used_at=?,verification_expires_at=0,verification_used_at=?,outbox_id=? WHERE user_id=?",
              [now(), now(), outbox, userId],
            );
          } else {
            await this.confirmationMail(checkout, userId);
            await this.registrationMail(userId, credential, verification);
          }
        } else {
          const confirmation = await this.enqueue(
            email,
            "Blitz Elements development purchase confirmation",
            `DEVELOPMENT ONLY — no funds transferred.\nPurchase ${input.checkoutId}\n${snapshot["product_name"]} · ${snapshot["plan_name"]}\nContinue using your existing credentials: ${this.config.origin}/login\nSupport: ${process.env["MAIL_REPLY_TO"] ?? "products@blitzelement.com"}`,
          );
          await this.audit(
            "checkout_confirmation_email_queued",
            userId,
            input.checkoutId + "/" + confirmation,
          );
        }
        await this.audit("mock_purchase_fulfilled", userId, orderId, business);
        return this.order(input.checkoutId, browserKey);
      });
    } finally {
      await this.c.query("SELECT RELEASE_LOCK(?)", [lock]);
    }
  }
  private async confirmationMail(quote: RowDataPacket, user: string) {
    const snapshot = JSON.parse(String(quote["snapshot"]));
    const outbox = await this.enqueue(
      String(quote["email"]),
      "Blitz Elements purchase confirmation",
      `Your development test checkout is complete; no funds were transferred.\nPurchase reference: ${quote["id"]}\n${snapshot.product_name} - ${snapshot.plan_name}\nContinue with your existing account or the separately issued setup instructions: ${this.config.origin}/login`,
    );
    await this.audit(
      "checkout_confirmation_email_queued",
      user,
      String(quote["id"]) + "/" + outbox,
    );
    return outbox;
  }
  private async renewRegistration(user: string, locked: RowDataPacket) {
    if (locked["password_set_at"]) return null;
    const cooldown = await one(
      this.c,
      "SELECT issued_at FROM be_onboarding_reissue_limits WHERE user_id=? FOR UPDATE",
      [user],
    );
    if (cooldown && now() - Number(cooldown["issued_at"]) < 60) return null;
    if (locked["outbox_id"])
      await this.c.execute(
        "UPDATE be_security_outbox SET status='expired',payload_cipher=NULL WHERE id=? AND status='pending'",
        [locked["outbox_id"]],
      );
    await this.c.execute(
      "INSERT INTO be_onboarding_reissue_limits(user_id,issued_at) VALUES (?,?) ON DUPLICATE KEY UPDATE issued_at=VALUES(issued_at)",
      [user, now()],
    );
    const credential = randomHex(18),
      verification = randomHex();
    await this.c.execute(
      "UPDATE be_purchase_onboarding SET credential_hash=?,credential_expires_at=?,credential_used_at=NULL,verification_hash=?,verification_expires_at=?,verification_used_at=NULL WHERE user_id=?",
      [
        await passwordHash(credential),
        now() + temporaryPasswordLifetime,
        digest(verification),
        now() + 1800,
        user,
      ],
    );
    await this.c.execute(
      "UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL",
      [now(), user],
    );
    return this.registrationMail(user, credential, verification, true);
  }
  async registrationMail(
    user: string,
    credential: string,
    verification: string,
    replacement = false,
  ) {
    let r = await one(
      this.c,
      "SELECT u.name,c.email,mc.id AS reference,mc.snapshot,e.expires_at FROM be_purchase_onboarding p JOIN be_users u ON u.id=p.user_id JOIN be_contacts c ON c.user_id=u.id JOIN be_mock_checkouts mc ON mc.order_id=p.order_id JOIN be_entitlements e ON e.order_id=p.order_id WHERE p.user_id=?",
      [user],
    );
    let complimentary = false;
    if (!r && (await phase35Ready(this.c))) {
      r = await one(
        this.c,
        "SELECT u.name,c.email,g.id AS reference,g.expires_at FROM be_purchase_onboarding p JOIN be_complimentary_grants g ON g.id=p.complimentary_grant_id JOIN be_users u ON u.id=p.user_id JOIN be_contacts c ON c.user_id=u.id WHERE p.user_id=?",
        [user],
      );
      if (r) {
        complimentary = true;
        r["snapshot"] = JSON.stringify({
          product_name: "Complimentary business access",
          plan_name: "Authorized complimentary access",
          duration_days: "authorized validity",
        });
      }
    }
    if (!r) throw unavailable();
    const s = JSON.parse(String(r!["snapshot"]));
    const outbox = await this.enqueue(
      String(r!["email"]),
      replacement
        ? "Your Blitz Elements Temporary Password"
        : "Welcome to Blitz Elements — Activate Your Account",
      `Hello ${r!["name"]},\nWelcome to Blitz Elements. ${complimentary ? "Your complimentary business access is authorized. No purchase is required." : "Your checkout is complete. No money has been charged."}\nReference: ${r!["reference"]}\n${s.product_name} · ${s.plan_name}\nAccess validity: ${r!["expires_at"] ?? "until revoked"}.\nVerify your email (30 minutes): ${this.config.origin}/purchase/verify#token=${verification}\nLogin email: ${r!["email"]}\nTemporary Password: ${credential}\nYour Temporary Password is valid for 24 hours and can be used once for account setup. After verification, sign in and establish your permanent password, then complete two-factor authentication before business setup. Never share this password.\nRequest Password: ${this.config.origin}/request-password\nSupport: ${process.env["MAIL_REPLY_TO"] ?? "products@blitzelement.com"}`,
    );
    await this.c.execute(
      "UPDATE be_purchase_onboarding SET outbox_id=? WHERE user_id=?",
      [outbox, user],
    );
    await this.audit(
      "checkout_registration_email_queued",
      user,
      String(r!["reference"]) + "/" + outbox,
    );
    return outbox;
  }
  async verify(data: Record<string, unknown>) {
    const { token } = parse(
      z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }).strict(),
      data,
    );
    return transaction(this.c, async () => {
      const r = await one(
        this.c,
        "SELECT p.*,u.status FROM be_purchase_onboarding p JOIN be_users u ON u.id=p.user_id WHERE p.verification_hash=? FOR UPDATE",
        [digest(token)],
      );
      if (
        !r ||
        r["verification_used_at"] ||
        Number(r["verification_expires_at"]) <= now() ||
        !["pending", "active"].includes(String(r["status"]))
      )
        throw new ApiError(
          400,
          "invalid_token",
          "This verification link is invalid or expired.",
        );
      await this.validPurchase(String(r["user_id"]));
      await this.c.execute(
        "UPDATE be_purchase_onboarding SET verification_used_at=? WHERE user_id=?",
        [now(), r["user_id"]],
      );
      await this.c.execute(
        "UPDATE be_contacts SET verified_at=COALESCE(verified_at,UTC_TIMESTAMP()) WHERE user_id=?",
        [r["user_id"]],
      );
      await this.c.execute(
        "UPDATE be_users SET status='active',email_verified_at=COALESCE(email_verified_at,UTC_TIMESTAMP()) WHERE id=?",
        [r["user_id"]],
      );
      await this.c.execute(
        "UPDATE be_pending_owners SET status='activated' WHERE user_id=?",
        [r["user_id"]],
      );
      await this.audit(
        "purchase_contact_verified",
        String(r["user_id"]),
        String(r["order_id"]),
      );
      return {
        message:
          "Email verified. Sign in using your personal email and Temporary Password.",
        destination: "/login",
      };
    });
  }
  async validPurchase(user: string, lock = false) {
    if (await phase35Ready(this.c)) {
      const complimentary = await one(
        this.c,
        "SELECT p.*,u.status AS user_status,g.status AS grant_status,g.expires_at FROM be_purchase_onboarding p JOIN be_users u ON u.id=p.user_id JOIN be_complimentary_grants g ON g.id=p.complimentary_grant_id AND g.user_id=p.user_id WHERE p.user_id=?" +
          (lock ? " FOR UPDATE" : ""),
        [user],
      );
      if (complimentary) {
        if (
          !["pending", "active"].includes(
            String(complimentary["user_status"]),
          ) ||
          complimentary["grant_status"] !== "active" ||
          (complimentary["expires_at"] &&
            Date.parse(String(complimentary["expires_at"]) + "Z") <= Date.now())
        )
          throw new ApiError(
            403,
            "onboarding_unavailable",
            "Authorized access is required to continue setup.",
          );
        return complimentary;
      }
    }
    requirePhase3(this.config);
    const r = await one(
      this.c,
      "SELECT p.*,u.status AS user_status,o.status AS order_status,e.status AS grant_status,e.expires_at FROM be_purchase_onboarding p JOIN be_users u ON u.id=p.user_id JOIN be_orders o ON o.id=p.order_id AND o.user_id=p.user_id JOIN be_entitlements e ON e.order_id=o.id AND e.user_id=p.user_id WHERE p.user_id=?" +
        (lock ? " FOR UPDATE" : ""),
      [user],
    );
    if (
      !r ||
      !["pending", "active"].includes(String(r["user_status"])) ||
      r["order_status"] !== "paid" ||
      r["grant_status"] !== "active" ||
      Date.parse(String(r["expires_at"]) + "Z") <= Date.now()
    )
      throw new ApiError(
        403,
        "onboarding_unavailable",
        "A valid unsuspended purchase is required to continue setup.",
      );
    return r;
  }
  async reissue(identifier: unknown) {
    const email = contactEmail(identifier);
    const r = await one(
      this.c,
      "SELECT p.*,u.email,u.status FROM be_purchase_onboarding p JOIN be_users u ON u.id=p.user_id WHERE u.email=? AND u.email NOT IN ('admin@blitzelement.com','products@blitzelement.com') AND NOT EXISTS (SELECT 1 FROM be_platform_roles pr WHERE pr.user_id=u.id)",
      [email],
    );
    const message =
      "If your account is eligible for setup, you will receive an email with further instructions. For an activated account, use Forgot Password.";
    if (!r || !["pending", "active"].includes(String(r["status"])))
      return { message };
    try {
      await this.validPurchase(String(r["user_id"]));
    } catch (e) {
      if (e instanceof ApiError) return { message };
      throw e;
    }
    return transaction(this.c, async () => {
      const locked = await this.validPurchase(String(r["user_id"]), true);
      if (
        await one(
          this.c,
          "SELECT user_id FROM be_platform_roles WHERE user_id=? FOR UPDATE",
          [r["user_id"]],
        )
      )
        return { message };
      if (locked["password_set_at"]) return { message };
      if (!this.config.production && !developmentDeliveryTransport(email))
        return { message };
      if (!(await this.renewRegistration(String(r["user_id"]), locked)))
        return { message };
      await this.audit(
        "onboarding_continuation_queued",
        String(r["user_id"]),
        String(r["order_id"]),
      );
      return { message };
    });
  }
  async status(user: string) {
    if (await phase35Ready(this.c)) {
      const grant = await one(
        this.c,
        "SELECT p.*,u.name,c.email,c.verified_at,u.status AS user_status,g.status AS grant_status,g.expires_at,g.scope FROM be_purchase_onboarding p JOIN be_complimentary_grants g ON g.id=p.complimentary_grant_id JOIN be_users u ON u.id=p.user_id JOIN be_contacts c ON c.user_id=u.id WHERE p.user_id=?",
        [user],
      );
      if (grant) {
        const logo = grant["logo_id"]
          ? await one(
              this.c,
              "SELECT png FROM be_onboarding_logos WHERE id=? AND user_id=?",
              [grant["logo_id"], user],
            )
          : null;
        const valid =
          grant["grant_status"] === "active" &&
          (!grant["expires_at"] ||
            Date.parse(String(grant["expires_at"]) + "Z") > Date.now());
        return {
          state: !["active", "pending"].includes(String(grant["user_status"]))
            ? "suspended"
            : !valid
              ? "expired"
              : grant["completed_at"]
                ? "completed"
                : !grant["verified_at"]
                  ? "verification_pending"
                  : !grant["password_set_at"]
                    ? "setup"
                    : "security",
          personalEmail: grant["email"],
          name: grant["name"],
          passwordSet: !!grant["password_set_at"],
          draft: JSON.parse(String(grant["draft"] ?? "{}")),
          logo: logo
            ? "data:image/png;base64," +
              (logo["png"] as Buffer).toString("base64")
            : null,
          businessId: grant["business_id"]
            ? String(grant["business_id"])
            : null,
          expiresAt: grant["expires_at"],
          reference: grant["complimentary_grant_id"],
          snapshot: {
            product_name: "Complimentary business access",
            plan_name: "Authorized complimentary access",
            product_code: "complimentary",
            amount_minor: 0,
            currency: "NPR",
            duration_days: 0,
            features: [],
            limits: [],
            grantKind: "complimentary",
          },
          industries: businessIndustries,
          mock: false,
        };
      }
    }
    const p = await one(
      this.c,
      "SELECT p.*,u.name,c.email,c.verified_at,u.status AS user_status,o.status AS order_status,e.status AS grant_status,e.expires_at,mc.id AS reference,mc.snapshot FROM be_purchase_onboarding p JOIN be_users u ON u.id=p.user_id JOIN be_contacts c ON c.user_id=u.id JOIN be_orders o ON o.id=p.order_id AND o.user_id=p.user_id JOIN be_entitlements e ON e.order_id=o.id AND e.user_id=p.user_id JOIN be_mock_checkouts mc ON mc.order_id=o.id WHERE p.user_id=?",
      [user],
    );
    if (!p) throw new ApiError(404, "not_found", "Onboarding not found.");
    const state =
      p["user_status"] !== "active"
        ? "suspended"
        : p["order_status"] !== "paid" || p["grant_status"] !== "active"
          ? "cancelled"
          : Date.parse(String(p["expires_at"]) + "Z") <= Date.now()
            ? "expired"
            : p["completed_at"]
              ? "completed"
              : !p["verified_at"]
                ? "verification_pending"
                : !p["password_set_at"]
                  ? "setup"
                  : "security";
    const logo = p["logo_id"]
      ? await one(
          this.c,
          "SELECT png FROM be_onboarding_logos WHERE id=? AND user_id=?",
          [p["logo_id"], user],
        )
      : null;
    return {
      state,
      personalEmail: p["email"],
      name: p["name"],
      passwordSet: !!p["password_set_at"],
      draft: p["draft"] ? JSON.parse(String(p["draft"])) : {},
      logo: logo
        ? "data:image/png;base64," + (logo["png"] as Buffer).toString("base64")
        : null,
      businessId: p["business_id"] ? String(p["business_id"]) : null,
      expiresAt: p["expires_at"],
      reference: p["reference"],
      snapshot: JSON.parse(String(p["snapshot"])),
      industries: businessIndustries,
      mock: true,
    };
  }
  async draft(user: string, data: Record<string, unknown>) {
    const input = parse(draftSchema, data);
    if (input.businessPhone && !input.phoneCountry)
      throw new ApiError(
        422,
        "invalid_phone",
        "Choose the business Phone dialing code.",
      );
    if (input.phoneCountry && input.businessPhone) {
      try {
        if (input.country) countryCode(input.country);
        input.businessPhone = internationalPhone(
          input.businessPhone,
          input.phoneCountry,
        );
      } catch {
        throw new ApiError(
          422,
          "invalid_phone",
          "Check the business Phone and country.",
        );
      }
    }
    if (input.industry === "other" && !input.customIndustry?.trim())
      throw new ApiError(
        422,
        "invalid_industry",
        "Describe your business type.",
      );
    if (
      input.industry &&
      !businessIndustries.some((i) => i[0] === input.industry)
    )
      throw new ApiError(422, "invalid_industry", "Select a business type.");
    return transaction(this.c, async () => {
      const p = await this.validPurchase(user, true);
      if (p["completed_at"])
        throw new ApiError(
          409,
          "already_completed",
          "Business setup is complete.",
        );
      await this.c.execute(
        "UPDATE be_purchase_onboarding SET draft=? WHERE user_id=?",
        [JSON.stringify(input), user],
      );
      return { message: "Draft saved." };
    });
  }
  async logo(user: string, data: Record<string, unknown>) {
    const input = parse(z.object({ image: z.string() }).strict(), data),
      png = normalizeLogo(input.image);
    return transaction(this.c, async () => {
      const p = await this.validPurchase(user, true);
      if (p["completed_at"])
        throw new ApiError(
          409,
          "already_completed",
          "Business setup is complete.",
        );
      const id = randomHex(16);
      await this.c.execute(
        "INSERT INTO be_onboarding_logos(id,user_id,png) VALUES (?,?,?)",
        [id, user, png],
      );
      await this.c.execute(
        "UPDATE be_purchase_onboarding SET logo_id=? WHERE user_id=?",
        [id, user],
      );
      return {
        message: "Logo saved.",
        logo: "data:image/png;base64," + png.toString("base64"),
      };
    });
  }
  async permanentPassword(
    user: string,
    data: Record<string, unknown>,
    rotate: (version: number) => Promise<void>,
  ) {
    parse(
      z
        .object({ password: z.string(), passwordConfirmation: z.string() })
        .strict(),
      data,
    );
    const hash = await passwordHash(onboardingPassword(data));
    return transaction(this.c, async () => {
      const p = await this.validPurchase(user, true);
      if (p["password_set_at"])
        throw new ApiError(
          409,
          "already_completed",
          "Your permanent password is already set. Use account security to change it.",
        );
      await this.c.execute(
        "UPDATE be_users SET password_hash=?,session_version=session_version+1 WHERE id=?",
        [hash, user],
      );
      await this.c.execute(
        "UPDATE be_purchase_onboarding SET password_set_at=UTC_TIMESTAMP(),credential_used_at=?,credential_hash='!consumed' WHERE user_id=?",
        [now(), user],
      );
      const version = Number(
        (await one(this.c, "SELECT session_version FROM be_users WHERE id=?", [
          user,
        ]))!["session_version"],
      );
      await rotate(version);
      await this.audit(
        "onboarding_permanent_password_set",
        user,
        String(p["complimentary_grant_id"] ?? p["order_id"]),
      );
      const contact = await one(
        this.c,
        "SELECT email FROM be_contacts WHERE user_id=?",
        [user],
      );
      await this.enqueue(
        String(contact!["email"]),
        "Blitz Elements permanent password established",
        `Your permanent password has been established. Your Temporary Password can no longer be used. Complete mandatory two-factor authentication before business setup.\nReview account security if this was unexpected: ${this.config.origin}/account/security\nSupport: ${process.env["MAIL_REPLY_TO"] ?? "products@blitzelement.com"}`,
      );
      return {
        message:
          "Permanent password saved. Complete two-factor authentication.",
        destination: "/security/verify",
      };
    });
  }
  async complete(
    session: Session,
    rotate: (membership: string) => Promise<void>,
  ) {
    const user = String(session["user_id"]);
    if (
      !session["mfa_at"] ||
      now() - Number(session["mfa_at"]) > 300 ||
      !session["reauth_at"] ||
      now() - Number(session["reauth_at"]) > 300 ||
      session["stage"] !== "active"
    )
      throw new ApiError(
        403,
        "fresh_mfa_required",
        "Confirm your password and authenticator before completing setup.",
      );
    return transaction(this.c, async () => {
      const p = await this.validPurchase(user, true);
      if (p["business_id"])
        return {
          businessId: String(p["business_id"]),
          destination: "/business",
        };
      if (!p["password_set_at"])
        throw new ApiError(
          403,
          "permanent_password_required",
          "Set your permanent password first.",
        );
      const draft = parse(
        completeSchema,
        JSON.parse(String(p["draft"] ?? "{}")),
      );
      const industry = businessIndustries.find((i) => i[0] === draft.industry);
      try {
        countryCode(draft.country);
        draft.businessPhone = internationalPhone(
          draft.businessPhone,
          draft.phoneCountry,
        );
      } catch {
        throw new ApiError(
          422,
          "invalid_phone",
          "Review the business country, Phone and dialing code before completing setup.",
        );
      }
      if (!industry)
        throw new ApiError(422, "invalid_industry", "Select a business type.");
      if (draft.industry === "other" && !draft.customIndustry?.trim())
        throw new ApiError(
          422,
          "invalid_industry",
          "Describe your business type.",
        );
      if (
        await one(
          this.c,
          "SELECT id FROM be_memberships WHERE user_id=? LIMIT 1",
          [user],
        )
      )
        throw unavailable();
      const order: Record<string, unknown> = p["complimentary_grant_id"]
        ? { currency: "NPR" }
        : (await one(this.c, "SELECT * FROM be_orders WHERE id=? FOR UPDATE", [
            p["order_id"],
          ]))!;
      const [created] = await this.c.execute<ResultSetHeader>(
        "INSERT INTO be_businesses(name,business_type,currency,staff_count,timezone) VALUES (?,?,?,1,?)",
        [
          draft.name,
          String(
            draft.industry === "other" ? draft.customIndustry : industry[1],
          ),
          String(order["currency"]),
          this.config.timezone,
        ],
      );
      const business = String(created.insertId);
      await allocateNamespace(this.c, business, draft.name);
      const [central] = await this.c.execute<ResultSetHeader>(
        "INSERT INTO be_memberships(user_id,business_id,role,status) VALUES (?,?,'main_owner','active')",
        [user, business],
      );
      await this.c.execute(
        "INSERT INTO be_ownership(business_id,membership_id) VALUES (?,?)",
        [business, central.insertId],
      );
      if (p["complimentary_grant_id"]) {
        await this.c.execute(
          "UPDATE be_complimentary_grants SET business_id=? WHERE id=? AND user_id=? AND business_id IS NULL",
          [business, p["complimentary_grant_id"], user],
        );
      } else {
        const [productMember] = await this.c.execute<ResultSetHeader>(
          "INSERT INTO be_product_memberships(user_id,business_id,product_code,role) VALUES (?,?,?,'member')",
          [user, business, String(order["product_code"])],
        );
        await this.c.execute(
          "INSERT INTO be_business_products(business_id,product_code,owner_membership_id) VALUES (?,?,?)",
          [business, String(order["product_code"]), productMember.insertId],
        );
        await this.c.execute("UPDATE be_orders SET business_id=? WHERE id=?", [
          business,
          p["order_id"],
        ]);
        await this.c.execute(
          "UPDATE be_entitlements SET business_id=? WHERE order_id=? AND business_id IS NULL",
          [business, p["order_id"]],
        );
        // Multiple paid pending purchases for the same verified identity allocate
        // to this one workspace; they never authorize a second business.
        const additional = await rows(
          this.c,
          "SELECT o.id,o.product_code FROM be_orders o JOIN be_mock_checkouts mc ON mc.order_id=o.id JOIN be_entitlements e ON e.order_id=o.id WHERE o.user_id=? AND o.business_id IS NULL AND o.status='paid' AND e.status='active' AND e.expires_at>UTC_TIMESTAMP() FOR UPDATE",
          [user],
        );
        for (const grant of additional) {
          if (
            !(await one(
              this.c,
              "SELECT business_id FROM be_business_products WHERE business_id=? AND product_code=?",
              [business, grant["product_code"]],
            ))
          ) {
            const [member] = await this.c.execute<ResultSetHeader>(
              "INSERT INTO be_product_memberships(user_id,business_id,product_code,role) VALUES (?,?,?,'member')",
              [user, business, grant["product_code"]],
            );
            await this.c.execute(
              "INSERT INTO be_business_products(business_id,product_code,owner_membership_id) VALUES (?,?,?)",
              [business, grant["product_code"], member.insertId],
            );
          }
          await this.c.execute(
            "UPDATE be_orders SET business_id=? WHERE id=?",
            [business, grant["id"]],
          );
          await this.c.execute(
            "UPDATE be_entitlements SET business_id=? WHERE order_id=?",
            [business, grant["id"]],
          );
        }
      }
      await this.c.execute(
        "INSERT INTO be_business_profiles(business_id,owner_user_id,industry_key,address,contact_email,contact_phone,logo_id) VALUES (?,?,?,?,?,?,?)",
        [
          business,
          user,
          industry[0],
          draft.address,
          contactEmail(draft.businessEmail),
          draft.businessPhone,
          p["logo_id"],
        ],
      );
      await this.c.execute(
        "UPDATE be_purchase_onboarding SET business_id=?,completed_at=UTC_TIMESTAMP(),credential_hash='!consumed',credential_used_at=? WHERE user_id=?",
        [business, now(), user],
      );
      await rotate(String(central.insertId));
      await this.audit(
        p["complimentary_grant_id"]
          ? "complimentary_business_onboarding_completed"
          : "mock_business_onboarding_completed",
        user,
        String(p["complimentary_grant_id"] ?? p["order_id"]),
        business,
      );
      const contact = (await one(
        this.c,
        "SELECT email FROM be_contacts WHERE user_id=?",
        [user],
      ))!;
      await this.enqueue(
        String(contact["email"]),
        "Blitz Elements business setup complete",
        `Your business ${draft.name} is ready for its secure overview.\n${p["complimentary_grant_id"] ? "Your authorized complimentary access is bound to this business." : "No funds transferred."} Unfinished product modules remain unavailable.\nContinue: ${this.config.origin}/business\nIf unexpected, review account security.`,
      );
      return { businessId: business, destination: "/business" };
    });
  }
  async dashboard(session: Session) {
    const user = String(session["user_id"]);
    const record = await one(
      this.c,
      "SELECT b.id,b.name,b.business_type,b.created_at,bi.namespace,bp.address,bp.contact_email,bp.contact_phone FROM be_businesses b JOIN be_business_profiles bp ON bp.business_id=b.id JOIN be_business_identity bi ON bi.business_id=b.id JOIN be_ownership o ON o.business_id=b.id JOIN be_memberships m ON m.id=o.membership_id WHERE m.user_id=? AND m.role='main_owner' AND m.status='active' AND bi.status='active'",
      [user],
    );
    if (!record)
      throw new ApiError(403, "forbidden", "Business ownership is required.");
    return {
      ...(await this.status(user)),
      business: record,
      activities: await rows(
        this.c,
        "SELECT event,created_at FROM be_audit_events WHERE actor_id=? AND business_id=? ORDER BY id DESC LIMIT 10",
        [user, record["id"]],
      ),
      purchases: await rows(
        this.c,
        "SELECT o.id,o.status,o.created_at,e.expires_at,e.status AS subscription_status,mc.snapshot FROM be_orders o JOIN be_mock_checkouts mc ON mc.order_id=o.id JOIN be_entitlements e ON e.order_id=o.id WHERE o.user_id=? AND o.business_id=? ORDER BY o.id DESC LIMIT 30",
        [user, record["id"]],
      ),
      modulesAvailable: false,
      securityEvents: await rows(
        this.c,
        "SELECT event,result,created_at FROM be_security_events WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT 5",
        [user],
      ),
      registrationDelivery: await one(
        this.c,
        "SELECT so.status,so.attempts,mr.transport,mr.accepted_at FROM be_purchase_onboarding p JOIN be_security_outbox so ON so.id=p.outbox_id LEFT JOIN be_phase3_mail_receipts mr ON mr.outbox_id=so.id WHERE p.user_id=?",
        [user],
      ),
    };
  }
  async administration(actor: Actor, url: URL) {
    await permit(this.c, actor, "platform.account.self");
    await permit(this.c, actor, "platform.subscribers.view");
    const conditions: string[] = [],
      args: (string | number | null)[] = [];
    const q = url.searchParams.get("q")?.slice(0, 120);
    if (q) {
      conditions.push(
        "(mc.email LIKE ? OR mc.customer_name LIKE ? OR mc.id LIKE ?)",
      );
      args.push(...Array(3).fill("%" + q + "%"));
    }
    const status = url.searchParams.get("status");
    if (status) {
      if (!["paid", "pending", "failed", "cancelled"].includes(status))
        throw new ApiError(
          422,
          "validation_failed",
          "Invalid purchase status.",
        );
      conditions.push("mc.status=?");
      args.push(status);
    }
    return listing(
      this.c,
      url,
      "SELECT mc.id,1 AS mock,mc.status,mc.customer_name,mc.email,mc.created_at,mc.order_id,p.business_id,p.password_set_at,p.completed_at,c.verified_at,e.expires_at,e.status AS subscription_status,pay.status AS reconciliation_status,so.status AS delivery_status,so.attempts,mr.transport AS delivery_transport,mr.accepted_at AS delivery_accepted_at,CASE WHEN mc.status<>'paid' THEN 'payment_pending' WHEN u.status<>'active' AND u.status<>'pending' THEN 'suspended' WHEN e.status<>'active' THEN 'revoked' WHEN e.expires_at<=UTC_TIMESTAMP() THEN 'expired' WHEN p.completed_at IS NOT NULL THEN 'completed' WHEN c.verified_at IS NULL THEN 'verification_pending' WHEN p.password_set_at IS NULL THEN 'setup_pending' ELSE 'security_or_completion_pending' END AS onboarding_state,(SELECT COUNT(*) FROM be_mock_payment_attempts a WHERE a.checkout_id=mc.id) AS payment_attempts,(SELECT ae.event FROM be_audit_events ae WHERE ae.actor_id=o.user_id AND BINARY ae.resource_id=BINARY CAST(o.id AS CHAR) AND ae.event IN ('mock_purchase_fulfilled','mock_business_onboarding_completed','purchase_contact_verified','onboarding_permanent_password_set','onboarding_continuation_queued') ORDER BY ae.id DESC LIMIT 1) AS latest_audit_event",
      "FROM be_mock_checkouts mc LEFT JOIN be_orders o ON o.id=mc.order_id LEFT JOIN be_users u ON u.id=o.user_id LEFT JOIN be_purchase_onboarding p ON p.user_id=o.user_id LEFT JOIN be_contacts c ON c.user_id=o.user_id LEFT JOIN be_entitlements e ON e.order_id=o.id LEFT JOIN be_payments pay ON pay.order_id=o.id LEFT JOIN be_security_outbox so ON so.id=p.outbox_id LEFT JOIN be_phase3_mail_receipts mr ON mr.outbox_id=so.id",
      conditions,
      args,
      url.searchParams.get("sort") === "oldest"
        ? "mc.created_at ASC,mc.id ASC"
        : "mc.created_at DESC,mc.id DESC",
    );
  }
}
