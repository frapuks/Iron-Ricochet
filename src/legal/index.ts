import type { Locale } from "@/i18n/config";
import { en } from "./en";
import { fr } from "./fr";
import type { LegalDoc, LegalFacts, LegalKind } from "./types";

export { LEGAL_UPDATED, REPO_URL, TO_FILL } from "./constants";

const DOCS = { fr, en } satisfies Record<Locale, Record<LegalKind, (f: LegalFacts) => LegalDoc>>;

export function legalDoc(kind: LegalKind, locale: Locale, facts: LegalFacts): LegalDoc {
  return DOCS[locale][kind](facts);
}
