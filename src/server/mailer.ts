import { randomBytes } from "node:crypto";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";

export type MailMessage = { to: string; subject: string; text: string; html: string };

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
        const body = { to: m.to, subject: m.subject, text: m.text, html: m.html, createdAt: new Date().toISOString() };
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

/** Errors are logged and re-thrown: callers decide what to do with them. */
export async function sendMail(m: MailMessage): Promise<void> {
  transport ??= createMailTransport(process.env);
  try {
    await transport.send(m);
  } catch (err) {
    console.error("[mail] send failed:", m.subject, err);
    throw err;
  }
}
