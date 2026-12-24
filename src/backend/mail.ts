import nodemailer from "nodemailer";
import type { SendMailOptions } from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport/index.js";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { randomHex, seal, open } from "./crypto.ts";
import type { Environment } from "./config.ts";
import { realpath, writeFile, mkdir } from "node:fs/promises";
import { relative, isAbsolute, join } from "node:path";
import {
  phase3RecipientAllowed,
  scopedDevelopmentMail,
  developmentDeliveryTransport,
} from "./phase3-mail-policy.ts";

export async function enqueue(
  c: PoolConnection,
  to: string,
  subject: string,
  body: string,
  env: Environment = process.env,
  metadata: { invitationId?: string } = {},
) {
  const isolatedPhase3 = scopedDevelopmentMail(env);
  const selectedTransport = isolatedPhase3
    ? developmentDeliveryTransport(to, env)
    : null;
  if (isolatedPhase3 && !selectedTransport) throw Error("Mail unavailable.");
  const id = randomHex(16);
  const time = Math.floor(Date.now() / 1000);
  await c.execute(
    "INSERT INTO be_security_outbox(id,payload_cipher,available_at,expires_at) VALUES (?,?,?,?)",
    [
      id,
      await seal(
        JSON.stringify({ to, subject, body, ...metadata }),
        env["MFA_ENCRYPTION_KEY"] ?? "",
      ),
      time,
      time + 1800,
    ],
  );
  if (isolatedPhase3)
    await c.execute(
      "INSERT INTO be_phase3_mail_receipts(outbox_id,transport) VALUES (?,?)",
      [id, selectedTransport],
    );
  return id;
}
export function mailTemplate(
  subject: string,
  body: string,
  publicUrl: string,
  actionOrigin = publicUrl,
) {
  const escape = (s: string) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  const purchase =
    /development registration|development purchase|onboarding continuation|business setup complete|activate your account|temporary password|permanent password established/i.test(
      subject,
    );
  const links = body.match(/https?:\/\/[^\s<>]+/g) ?? [];
  const link = purchase
    ? links.find((value) => {
        try {
          const url = new URL(value);
          return (
            !url.username &&
            !url.password &&
            url.origin === new URL(actionOrigin).origin &&
            [
              "/purchase/verify",
              "/onboarding",
              "/business",
              "/login",
              "/account/security",
            ].includes(url.pathname)
          );
        } catch {
          return false;
        }
      })
    : links[0];
  const content =
    link && !purchase
      ? "Use the secure link below to continue. If you did not request this action, do not use the link."
      : body;
  const expiry = purchase
    ? "Your Temporary Password is valid for 24 hours. Verification links expire after 30 minutes. Permanent passwords are never emailed."
    : subject.toLowerCase().includes("invitation")
      ? "Invitation links expire after 24 hours."
      : /recovery|verification/i.test(subject)
        ? "Recovery links expire after 30 minutes."
        : "Review your account security if this activity was unexpected.";
  const html = purchase
    ? `<html lang="en"><body style="margin:0;background:#f6f5f2;font-family:Arial,sans-serif;color:#101b33"><table role="presentation" width="100%"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="560" style="width:100%;max-width:560px;background:#fff;border-radius:20px;overflow:hidden"><tr><td style="background:#101b33;padding:24px;border-bottom:4px solid #f97316"><img width="84" height="84" alt="Blitz Elements" style="background:#fff;border-radius:12px;vertical-align:middle" src="${escape(publicUrl.replace(/\/$/, "") + "/portfolio/brand/blitz-new-logo.png")}"/><span style="display:inline-block;vertical-align:middle;padding-left:16px;color:#fff;font-size:22px;font-weight:bold">Blitz <span style="color:#fb923c">Elements</span></span></td></tr><tr><td style="padding:32px 24px"><p style="font-size:11px;font-weight:bold;color:#c2410c;letter-spacing:2px">YOUR NEXT CHAPTER</p><h1 style="font-size:25px;line-height:1.3">${escape(subject)}</h1><p style="font-size:14px;line-height:1.9;white-space:pre-line;overflow-wrap:anywhere">${escape(content)}</p>${link ? `<p style="padding:18px 0"><a style="display:inline-block;background:#ea580c;color:#fff;padding:15px 24px;border-radius:10px;text-decoration:none;font-weight:bold" href="${escape(link)}">${new URL(link).pathname === "/purchase/verify" ? "Verify email & continue" : "Continue securely"}</a></p>` : ""}<p style="padding-top:20px;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.7;color:#64748b">${escape(/Temporary Password:/i.test(body) ? expiry : "Keep your account secure. Review unexpected activity from account security.")} Never share your password or recovery codes.</p></td></tr><tr><td style="background:#fff7ed;padding:18px 24px;font-size:12px;color:#9a3412">Blitz Elements · Secure account setup</td></tr></table></td></tr></table></body></html>`
    : `<html><body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#101b33"><table role="presentation" width="100%"><tr><td align="center" style="padding:24px"><table role="presentation" width="560" style="width:100%;max-width:560px;background:#ffffff;border-radius:16px"><tr><td style="background:#101b33;padding:24px;color:#fff;border-radius:16px 16px 0 0"><img width="120" height="120" style="background:#ffffff;padding:12px 20px;object-fit:contain" alt="Blitz Elements" src="${escape(publicUrl.replace(/\/$/, "") + "/portfolio/brand/blitz-new-logo.png")}"/></td></tr><tr><td style="padding:28px"><h1 style="font-size:22px">${escape(subject)}</h1><p style="line-height:1.7">${escape(content)}</p>${link ? `<p style="padding:16px 0"><a style="background:#eb6513;color:#fff;padding:14px 20px;border-radius:8px;text-decoration:none" href="${escape(link)}">Continue securely</a></p><p style="font-size:12px;word-break:break-all">${escape(link)}</p>` : ""}<p style="font-size:13px;color:#64748b">${escape(expiry)} Never share passwords, authenticator setup keys or recovery codes.</p><p style="font-size:12px">Blitz Elements · Account security</p></td></tr></table></td></tr></table></body></html>`;
  return {
    html,
    text: `${subject}\n\n${body}\n\n${expiry}\nNever share passwords or two-factor recovery codes.`,
  };
}
export async function sendMail(
  mail: { to: string; subject: string; body: string },
  id: string,
  env: Environment = process.env,
  factory: (options: SMTPTransport.Options) => {
    sendMail(message: SendMailOptions): Promise<unknown>;
    close(): void;
  } = nodemailer.createTransport,
) {
  if (scopedDevelopmentMail(env) && !phase3RecipientAllowed(mail.to, env))
    throw Error("Mail unavailable.");
  if (
    env["MAIL_TRANSPORT"] === "spool" &&
    ["development", "test", "production"].includes(env["APP_ENV"] ?? "")
  ) {
    if (!env["MAIL_SPOOL_PATH"])
      throw Error("MAIL_SPOOL_PATH is required for private capture.");
    await mkdir(env["MAIL_SPOOL_PATH"], { recursive: true, mode: 0o700 });
    const dir = await realpath(env["MAIL_SPOOL_PATH"]);
    const inside = relative(await realpath(process.cwd()), dir);
    if (!inside.startsWith("..") && !isAbsolute(inside))
      throw Error("Private spool outside the repository required.");
    await writeFile(
      join(dir, randomHex(16) + ".json"),
      JSON.stringify({
        ...mail,
        ...mailTemplate(
          mail.subject,
          mail.body,
          env["APP_PUBLIC_URL"] ?? "https://blitzelement.com",
          env["APP_URL"] ?? env["APP_PUBLIC_URL"] ?? "https://blitzelement.com",
        ),
        deliveryId: id,
      }),
      { flag: "wx", mode: 0o600 },
    );
    return;
  }
  if (
    env["MAIL_TRANSPORT"] !== "smtp" ||
    env["MAIL_SENDER_CONFIRMED"] !== "1" ||
    !env["MAIL_HOST"] ||
    !env["MAIL_USERNAME"] ||
    !env["MAIL_PASSWORD"] ||
    !env["MAIL_FROM"]
  )
    throw Error("Mail unavailable.");
  if (!(
    (env["MAIL_PORT"] === "465" && env["MAIL_ENCRYPTION"] === "ssl") ||
    (env["MAIL_PORT"] === "587" && env["MAIL_ENCRYPTION"] === "tls")
  ))
    throw Error("Mail unavailable.");
  const timeout = Number(env["MAIL_TIMEOUT"] ?? 15) * 1000;
  const transport = factory({
    host: env["MAIL_HOST"],
    port: Number(env["MAIL_PORT"]),
    secure: env["MAIL_PORT"] === "465",
    requireTLS: true,
    auth: { user: env["MAIL_USERNAME"], pass: env["MAIL_PASSWORD"] },
    tls: { rejectUnauthorized: true },
    connectionTimeout: timeout,
    greetingTimeout: timeout,
    socketTimeout: timeout,
    logger: false,
    debug: false,
  });
  try {
    const result = await transport.sendMail({
      from: {
        address: env["MAIL_FROM"],
        name: env["MAIL_FROM_NAME"] ?? "Blitz Elements",
      },
      to: mail.to,
      replyTo: env["MAIL_REPLY_TO"]
        ? {
            address: env["MAIL_REPLY_TO"],
            name: env["MAIL_REPLY_TO_NAME"] ?? "",
          }
        : undefined,
      subject: mail.subject,
      ...mailTemplate(
        mail.subject,
        mail.body,
        env["APP_PUBLIC_URL"] ?? "https://blitzelement.com",
        env["APP_URL"] ?? env["APP_PUBLIC_URL"] ?? "https://blitzelement.com",
      ),
      messageId: `<${id}@${env["MAIL_FROM"].split("@")[1]}>`,
    });
    {
      const accepted = (result as { accepted?: unknown[] } | undefined)
        ?.accepted;
      if (
        !accepted?.some(
          (v) =>
            typeof v === "string" && v.toLowerCase() === mail.to.toLowerCase(),
        )
      )
        throw Error("Mail unavailable.");
    }
  } finally {
    transport.close();
  }
}
export async function deliverOne(
  c: PoolConnection,
  env: Environment = process.env,
  delivery = sendMail,
  eligibleIds?: string[],
) {
  if (
    eligibleIds &&
    (!eligibleIds.length ||
      eligibleIds.length > 100 ||
      eligibleIds.some((id) => !/^[a-f0-9]{32}$/.test(id)))
  )
    return false;
  // Hold a connection-scoped delivery lock across SMTP and acknowledgement.
  // A lease alone permits overlapping delivery when a stalled worker resumes.
  const [locks] = await c.query<RowDataPacket[]>(
    "SELECT GET_LOCK('blitz_security_outbox_delivery',0) AS acquired",
  );
  if (Number(locks[0]?.["acquired"]) !== 1) return false;
  try {
    const time = Math.floor(Date.now() / 1000);
    let job: RowDataPacket | undefined;
    await c.beginTransaction();
    try {
      await c.execute(
        "UPDATE be_security_outbox SET status='expired',payload_cipher=NULL WHERE expires_at<=? AND status IN ('pending','processing')",
        [time],
      );
      const [rows] = await c.execute<RowDataPacket[]>(
        "SELECT * FROM be_security_outbox WHERE status IN ('pending','processing') AND available_at<=? AND expires_at>?" +
          (eligibleIds
            ? ` AND id IN (${eligibleIds.map(() => "?").join(",")})`
            : "") +
          " ORDER BY available_at,id LIMIT 1 FOR UPDATE",
        [time, time, ...(eligibleIds ?? [])],
      );
      job = rows[0];
      if (job)
        await c.execute(
          "UPDATE be_security_outbox SET status='processing',attempts=attempts+1,available_at=? WHERE id=?",
          [time + 300, job["id"]],
        );
      await c.commit();
    } catch (e) {
      await c.rollback();
      throw e;
    }
    if (!job) return false;
    try {
      const mail = JSON.parse(
        await open(
          String(job["payload_cipher"]),
          env["MFA_ENCRYPTION_KEY"] ?? "",
        ),
      ) as { to: string; subject: string; body: string };
      await delivery(mail, String(job["id"]), env);
      await c.execute(
        "INSERT INTO be_mail_attempts(outbox_id,outcome) VALUES (?,'delivered')",
        [job["id"]],
      );
      await c.execute(
        "UPDATE be_security_outbox SET status='delivered',payload_cipher=NULL WHERE id=?",
        [job["id"]],
      );
    } catch {
      await c.execute(
        "INSERT INTO be_mail_attempts(outbox_id,outcome,error_code) VALUES (?,'failed','mail_unavailable')",
        [job["id"]],
      );
      if (Number(job["attempts"]) + 1 >= Number(env["MAIL_MAX_ATTEMPTS"] ?? 5))
        await c.execute(
          "UPDATE be_security_outbox SET status='expired',payload_cipher=NULL WHERE id=?",
          [job["id"]],
        );
      else
        await c.execute(
          "UPDATE be_security_outbox SET status='pending',available_at=? WHERE id=?",
          [time + Number(env["MAIL_RETRY_DELAY_SECONDS"] ?? 300), job["id"]],
        );
    }
    return true;
  } finally {
    await c.query("SELECT RELEASE_LOCK('blitz_security_outbox_delivery')");
  }
}
