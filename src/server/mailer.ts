import { randomBytes } from "node:crypto";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Where replies go, when it is not SMTP_FROM (« Écris-nous » messages: the sender). */
  replyTo?: string;
};

export type MailTransport = { send(m: MailMessage): Promise<void> };

export function createMailTransport(env: NodeJS.ProcessEnv): MailTransport {
  if (env.SMTP_HOST) {
    const port = Number(env.SMTP_PORT || 587);
    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
      connectionTimeout: 10_000,
    });
    return {
      async send(m) {
        await transporter.sendMail({
          from: env.SMTP_FROM,
          to: m.to,
          replyTo: m.replyTo,
          subject: m.subject,
          text: m.text,
          html: m.html,
        });
      },
    };
  }

  if (env.MAIL_OUTBOX_DIR) {
    const dir = env.MAIL_OUTBOX_DIR;
    return {
      async send(m) {
        await mkdir(dir, { recursive: true });
        const name = `${Date.now()}-${randomBytes(4).toString("hex")}`;
        const final = path.join(dir, `${name}.json`);
        const tmp = `${final}.tmp`;
        const body = { to: m.to, replyTo: m.replyTo, subject: m.subject, text: m.text, html: m.html, createdAt: new Date().toISOString() };
        await writeFile(tmp, JSON.stringify(body, null, 2), "utf8");
        await rename(tmp, final);
      },
    };
  }

  return {
    async send(m) {
      if (env.NODE_ENV === "production") {
        // Never log the body: it holds one-time links.
        console.warn("[mail] SMTP_HOST not set, email not sent:", m.subject);
      } else {
        console.info(`[mail] to ${m.to}: ${m.subject}\n${m.text}`);
      }
    },
  };
}

let transport: MailTransport | undefined;

const EMAIL_ADDRESS = /[^\s<>()[\]"',;:@]+@[^\s<>()[\]"',;:@]+/g;

/**
 * A log-safe summary of an error: its code, the SMTP response code and the message with every
 * email address masked. Never the raw error, whose fields (envelope, rejected, response) can hold
 * recipients.
 */
export function describeMailError(err: unknown): string {
  if (!(err instanceof Error)) return "unknown error";
  const { code, responseCode } = err as { code?: unknown; responseCode?: unknown };
  const prefix = [code, responseCode].filter((x) => typeof x === "string" || typeof x === "number").join(" ");
  const message = err.message.replace(EMAIL_ADDRESS, "[address]");
  return prefix ? `${prefix}: ${message}` : message;
}

/** Thrown by sendMail instead of the transport's error, so callers can log it safely. */
export class MailSendError extends Error {
  constructor(summary: string) {
    super(`Mail not sent: ${summary}`);
    this.name = "MailSendError";
  }
}

/** Errors are logged (without recipients) and re-thrown as MailSendError: callers decide what to do. */
export async function sendMail(m: MailMessage): Promise<void> {
  transport ??= createMailTransport(process.env);
  try {
    await transport.send(m);
  } catch (err) {
    const summary = describeMailError(err);
    console.error("[mail] send failed:", m.subject, summary);
    throw new MailSendError(summary);
  }
}
