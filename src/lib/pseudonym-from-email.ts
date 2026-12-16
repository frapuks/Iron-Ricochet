import { PSEUDONYM_MAX } from "./story-input";

/**
 * The pseudonym given to a new account: the part of the email before the @, cut to the
 * pseudonym limit. The person can change it from « Mon compte » at any time.
 */
export function pseudonymFromEmail(email: string): string {
  const local = email.trim().split("@")[0]?.trim() ?? "";
  const name = Array.from(local).slice(0, PSEUDONYM_MAX).join("").trim();
  return name || "Ricochet";
}
