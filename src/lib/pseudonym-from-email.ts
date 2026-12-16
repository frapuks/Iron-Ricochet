import { PSEUDONYM_MAX } from "./story-input";

/**
 * The pseudonym given to a new account: the first word of the email, with a capital letter
 * (`jean.dupont1985@…` → « Jean »). The rest of the address (name, digits, +tag) is left out, so
 * that the public pseudonym does not give the address away. It can be changed from « Mon compte ».
 */
export function pseudonymFromEmail(email: string): string {
  const local = email.trim().split("@")[0] ?? "";
  const word = local.split(/[^\p{L}]+/u).find((w) => w.length > 0) ?? "";
  const name = Array.from(word).slice(0, PSEUDONYM_MAX).join("");
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : "Ricochet";
}
