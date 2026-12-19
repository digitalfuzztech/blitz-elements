import nodemailer from "nodemailer";
import type { SendMailOptions } from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport/index.js";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { randomHex, seal, open } from "./crypto.ts";
import type { Environment } from "./config.ts";
import { realpath, writeFile } from "node:fs/promises";
import { relative, isAbsolute, join } from "node:path";

export async function enqueue(
  c: PoolConnection,
  to: string,
  subject: string,
  body: string,
  env: Environment = process.env,
  metadata: { invitationId?: string } = {},
) {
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
  return id;
}
export function mailTemplate(subject: string, body: string, publicUrl: string) {
  const escape = (s: string) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  const link = /https?:\/\/[^\s<>]+/.exec(body)?.[0];
  const content = link
    ? "Use the secure link below to continue. If you did not request this action, do not use the link."
    : body;
  const expiry = subject.toLowerCase().includes("invitation")
    ? "Invitation links expire after 24 hours."
    : /recovery|verification/i.test(subject)
      ? "Recovery links expire after 30 minutes."
      : "Review your account security if this activity was unexpected.";
  const html = `<html><body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#101b33"><table role="presentation" width="100%"><tr><td align="center" style="padding:24px"><table role="presentation" width="560" style="width:100%;max-width:560px;background:#ffffff;border-radius:16px"><tr><td style="background:#101b33;padding:24px;color:#fff;border-radius:16px 16px 0 0"><img width="120" height="120" style="background:#ffffff;padding:12px 20px;object-fit:contain" alt="Blitz Elements" src="${escape(publicUrl.replace(/\/$/, "") + "/portfolio/brand/blitz-new-logo.png")}"/></td></tr><tr><td style="padding:28px"><h1 style="font-size:22px">${escape(subject)}</h1><p style="line-height:1.7">${escape(content)}</p>${link ? `<p style="padding:16px 0"><a style="background:#eb6513;color:#fff;padding:14px 20px;border-radius:8px;text-decoration:none" href="${escape(link)}">Continue securely</a></p><p style="font-size:12px;word-break:break-all">${escape(link)}</p>` : ""}<p style="font-size:13px;color:#64748b">${escape(expiry)} Never share passwords, authenticator setup keys or recovery codes.</p><p style="font-size:12px">Blitz Elements · Account security</p></td></tr></table></td></tr></table></body></html>`;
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
  if (
    env["MAIL_TRANSPORT"] === "spool" &&
    ["development", "test"].includes(env["APP_ENV"] ?? "")
  ) {
    const dir = await realpath(env["MAIL_SPOOL_PATH"] ?? "");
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
    await transport.sendMail({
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
      ),
      messageId: `<${id}@${env["MAIL_FROM"].split("@")[1]}>`,
    });
  } finally {
    transport.close();
  }
}
export async function deliverOne(
  c: PoolConnection,
  env: Environment = process.env,
  delivery = sendMail,
) {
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
        "SELECT * FROM be_security_outbox WHERE status IN ('pending','processing') AND available_at<=? AND expires_at>? ORDER BY available_at,id LIMIT 1 FOR UPDATE",
        [time, time],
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
