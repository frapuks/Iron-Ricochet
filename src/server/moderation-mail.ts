import { getAppUrl } from "@/lib/app-url";
import { renderEmail, type EmailLocale, type ModerationEmailKind } from "./email-templates";
import type { MailMessage } from "./mailer";

export type Recipient = { email: string; locale: EmailLocale; pseudonym: string | null };

/** Builds one moderation email in the recipient's language. `linkPath` is relative to the site. */
export async function moderationMail(
  kind: ModerationEmailKind,
  to: Recipient,
  values: Record<string, string | number>,
  linkPath?: string,
): Promise<MailMessage> {
  const m = await renderEmail(kind, to.locale, {
    pseudonym: to.pseudonym,
    link: linkPath ? getAppUrl() + linkPath : undefined,
    values,
  });
  return { to: to.email, ...m };
}
