import { getAppUrl } from "@/lib/app-url";
import type { FeedbackKind } from "@/lib/feedback-input";
import { isThrottled, MAIL_WINDOW_MS, recordAuthEvent } from "./auth-throttle";
import { escapeHtml } from "./email-templates";
import { getContactEmail } from "./legal-facts";
import { sendMail, type MailMessage } from "./mailer";

/** Messages one account can send from « Écris-nous » per hour. */
export const FEEDBACK_PER_USER_LIMIT = 5;
/** Messages all accounts together can send per hour: many throwaway accounts cannot flood the inbox or the email quota. */
export const FEEDBACK_GLOBAL_LIMIT = 30;
const GLOBAL_KEY = "feedback:all";

const KIND_LABELS: Record<FeedbackKind, string> = { bug: "Bug", idea: "Idée", other: "Autre" };

export type FeedbackSender = { id: string; email: string; emailVerified: boolean; pseudonym: string };

/** The email to the site's contact address (in French: it goes to the team); replies reach the sender. */
export function feedbackMail(to: string, sender: FeedbackSender, kind: FeedbackKind, message: string): MailMessage {
  // The pseudonym is checked at entry, but a subject must never carry a line break.
  const name = sender.pseudonym.replace(/[\r\n]+/g, " ");
  const subject = `[Ricochet] ${KIND_LABELS[kind]} · ${name}`;
  const from = `${name} <${sender.email}>`;
  const footer = `Envoyé depuis Mon compte sur ${getAppUrl()}. Répondre à cet email répond à ${sender.email}.`;
  const text = [`De : ${from}`, `Sujet : ${KIND_LABELS[kind]}`, message, footer].join("\n\n");
  const html =
    `<div style="font-family:Arial,sans-serif;color:#1F1B18;line-height:1.5">` +
    `<p style="margin:0 0 8px"><strong>De :</strong> ${escapeHtml(from)}</p>` +
    `<p style="margin:0 0 16px"><strong>Sujet :</strong> ${escapeHtml(KIND_LABELS[kind])}</p>` +
    `<p style="margin:0 0 16px;white-space:pre-wrap">${escapeHtml(message)}</p>` +
    `<p style="margin:0;font-size:13px;color:#57423D">${escapeHtml(footer)}</p>` +
    `</div>`;
  return { to, replyTo: sender.email, subject, text, html };
}

/**
 * Sends an « Écris-nous » message to the contact address. Only from a confirmed address, since
 * replies go there. Every attempt counts towards the hourly limits, sent or not, so a failing
 * mail server cannot be hammered either.
 */
export async function sendFeedback(
  sender: FeedbackSender,
  kind: FeedbackKind,
  message: string,
  now: Date = new Date(),
): Promise<{ ok: true } | { ok: false; reason: "unavailable" | "unverified" | "throttled" | "failed" }> {
  const to = getContactEmail();
  if (!to) return { ok: false, reason: "unavailable" };
  if (!sender.emailVerified) return { ok: false, reason: "unverified" };
  const key = `feedback:${sender.id}`;
  const rules = [
    { key, limit: FEEDBACK_PER_USER_LIMIT, windowMs: MAIL_WINDOW_MS },
    { key: GLOBAL_KEY, limit: FEEDBACK_GLOBAL_LIMIT, windowMs: MAIL_WINDOW_MS },
  ];
  if (await isThrottled(rules, now)) return { ok: false, reason: "throttled" };
  await recordAuthEvent([key, GLOBAL_KEY], now);
  try {
    await sendMail(feedbackMail(to, sender, kind, message));
  } catch {
    // sendMail already logged a summary without addresses.
    return { ok: false, reason: "failed" };
  }
  return { ok: true };
}
