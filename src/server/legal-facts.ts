import type { LegalFacts } from "@/legal/types";

type LegalEnv = Record<string, string | undefined>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidContactEmail(s: string): boolean {
  return EMAIL_RE.test(s);
}

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** The public contact address, or null when it is unset or not a valid address. */
export function getContactEmail(env: LegalEnv = process.env): string | null {
  const email = clean(env.CONTACT_EMAIL);
  return email && isValidContactEmail(email) ? email : null;
}

/** The owner's identity, read from the environment so it never enters the public repository. */
export function readLegalFacts(env: LegalEnv = process.env): LegalFacts {
  return {
    publisher: clean(env.LEGAL_PUBLISHER),
    address: clean(env.LEGAL_ADDRESS),
    host: clean(env.LEGAL_HOST),
    contactEmail: getContactEmail(env),
  };
}
