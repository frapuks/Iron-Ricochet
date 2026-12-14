import { createTranslator } from "next-intl";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";

export type ModerationEmailKind =
  | "reportAccepted"
  | "reportRejected"
  | "storyHidden"
  | "storyDeleted"
  | "passageDisputed"
  | "pseudonymReplaced"
  | "adminRecap";
export type EmailKind = "verifyEmail" | "resetPassword" | "changeEmail" | "emailChanged" | ModerationEmailKind;
export type EmailLocale = "fr" | "en";

const MESSAGES = { fr, en } as const;

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export type EmailVars = {
  pseudonym?: string | null;
  link?: string;
  values?: Record<string, string | number>;
};

export async function renderEmail(
  kind: EmailKind,
  locale: EmailLocale,
  vars: EmailVars,
): Promise<{ subject: string; text: string; html: string }> {
  const t = createTranslator({ locale, messages: MESSAGES[locale], namespace: "emails" });
  const values = vars.values ?? {};
  const hello = vars.pseudonym ? t("hello", { pseudonym: vars.pseudonym }) : t("helloNoName");
  const intro = t(`${kind}.intro`, values);
  // Only some kinds have an outro; the cast keeps the typed key lookup (checked at runtime by `has`).
  const outroKey = `${kind}.outro` as "storyHidden.outro";
  const outro = t.has(outroKey) ? t(outroKey, values) : null;
  const signature = t("signature");

  const text = [hello, intro, vars.link, outro, signature].filter((x): x is string => Boolean(x)).join("\n\n");

  const p = (s: string) => `<p style="margin:0 0 16px">${escapeHtml(s)}</p>`;
  let linkBlock = "";
  if (vars.link) {
    const link = escapeHtml(vars.link);
    linkBlock =
      `<p style="margin:0 0 16px"><a href="${link}" style="display:inline-block;background:#A13923;color:#FFFFFF;text-decoration:none;font-weight:600;padding:12px 24px;border-radius:999px">${escapeHtml(t("open"))}</a></p>` +
      `<p style="margin:0 0 16px;font-size:13px;color:#57423D;word-break:break-all">${link}</p>`;
  }
  const html =
    `<div style="font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#1F1B18;background:#FFF8F5;padding:24px;line-height:1.5">` +
    p(hello) +
    p(intro) +
    linkBlock +
    (outro ? p(outro) : "") +
    p(signature) +
    `</div>`;

  return { subject: t(`${kind}.subject`, values), text, html };
}
