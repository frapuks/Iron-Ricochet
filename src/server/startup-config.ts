import { isValidContactEmail } from "./legal-facts";

const isSet = (value: string | undefined) => Boolean(value?.trim());

/** APP_URL ends up in printed QR codes and in mails: it must be an absolute http(s) address. */
function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

/** Checks the environment once at startup. Messages name the variable, never its value. */
export function checkStartupConfig(env: NodeJS.ProcessEnv): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const production = env.NODE_ENV === "production";

  if (isSet(env.SMTP_HOST) && !isSet(env.SMTP_FROM)) errors.push("SMTP_FROM is required when SMTP_HOST is set");
  if (isSet(env.CONTACT_EMAIL) && !isValidContactEmail(env.CONTACT_EMAIL!.trim())) {
    errors.push("CONTACT_EMAIL is not a valid email address");
  }
  if (production && !isSet(env.APP_URL)) errors.push("APP_URL is required in production");
  if (isSet(env.APP_URL) && !isHttpUrl(env.APP_URL!.trim())) errors.push("APP_URL is not a valid http or https URL");

  const vapid = [env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY, env.VAPID_SUBJECT].filter(isSet).length;
  if (vapid > 0 && vapid < 3) {
    warnings.push("VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT must all be set for push notifications");
  }
  if (production && !isSet(env.SMTP_HOST)) warnings.push("SMTP_HOST is not set: no email will be sent");

  return { errors, warnings };
}
