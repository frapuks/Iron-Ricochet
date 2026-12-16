import { describe, expect, it } from "vitest";
import type { Locale } from "@/i18n/config";
import { legalDoc } from "./index";
import type { LegalDoc, LegalFacts, LegalKind } from "./types";

const facts: LegalFacts = { publisher: null, address: null, host: null, contactEmail: null };
const LOCALES: Locale[] = ["fr", "en"];

const REQUIRED_IDS: Record<LegalKind, string[]> = {
  legal: ["publisher", "host", "contact", "moderation", "source", "maps"],
  privacy: ["controller", "data", "purposes", "visibility", "cookies", "recipients", "retention", "rights", "minors", "security"],
  terms: [
    "purpose", "access", "accounts", "content", "token-of-the-month", "moderation",
    "tokens", "notifications", "liability", "deletion", "changes", "law",
  ],
};

function flat(doc: LegalDoc): string {
  return [
    doc.title,
    ...doc.sections.flatMap((s) => [s.heading, ...s.blocks.flatMap((b) => ("p" in b ? [b.p] : b.list))]),
  ].join("\n");
}

describe("legal documents", () => {
  for (const kind of Object.keys(REQUIRED_IDS) as LegalKind[]) {
    it(`${kind}: FR and EN have the required section ids, in order`, () => {
      for (const locale of LOCALES) {
        expect(legalDoc(kind, locale, facts).sections.map((s) => s.id)).toEqual(REQUIRED_IDS[kind]);
      }
    });
  }

  it("privacy names the cookies, durations, third parties and the minimum age", () => {
    for (const locale of LOCALES) {
      const text = flat(legalDoc("privacy", locale, facts));
      for (const needle of [
        "ricochet_device", "ricochet_holder", "ricochet_session", "NEXT_LOCALE", "ricochet_theme",
        "365", "400", "90", "OpenStreetMap", "Nominatim", "Google", "Mozilla", "Microsoft", "Apple", "15",
        "Brevo", "Backblaze",
      ]) {
        expect(text, `${locale} privacy should contain ${needle}`).toContain(needle);
      }
    }
  });

  it("FR: punctuation never starts a line alone, a non-breaking space holds it", () => {
    for (const kind of Object.keys(REQUIRED_IDS) as LegalKind[]) {
      expect(flat(legalDoc(kind, "fr", facts))).not.toMatch(/ [?!:;»]|« /);
    }
  });

  it("privacy states the retention the nightly purge and the backups apply", () => {
    const fr = flat(legalDoc("privacy", "fr", facts));
    expect(fr).toContain("les signalements\u00a0: jusqu’à la décision des admins, puis 1 an");
    expect(fr).toContain("au moment de chaque décision\u00a0: 3 ans");
    expect(fr).toContain("les sauvegardes de la base\u00a0: 14 jours");
    expect(fr).toContain("gardés 14 jours");
    const en = flat(legalDoc("privacy", "en", facts));
    expect(en).toContain("reports: until the admins decide, then 1 year");
    expect(en).toContain("at the time of each decision: 3 years");
    expect(en).toContain("database backups: 14 days");
  });

  it("only the identity facts can still be left to fill in", () => {
    for (const locale of LOCALES) {
      expect(flat(legalDoc("privacy", locale, { publisher: "Camille", address: "Lyon", host: "Chez moi", contactEmail: "bonjour@ricochet.test" }))).not.toMatch(/\[(à compléter|to be completed)\]/);
    }
  });

  it("FR privacy mentions the moderation log", () => {
    expect(flat(legalDoc("privacy", "fr", facts))).toContain("journal de modération");
  });

  it("privacy says anti-abuse counters can hold the typed email address", () => {
    expect(flat(legalDoc("privacy", "fr", facts))).toContain("adresse email saisie");
    expect(flat(legalDoc("privacy", "en", facts))).toContain("email address you typed");
  });

  it("privacy states the anti-abuse counters only count over one hour and are deleted by the next day", () => {
    expect(flat(legalDoc("privacy", "fr", facts))).toContain("ils ne comptent que sur 1 heure, et sont effacés au plus tard le lendemain");
    expect(flat(legalDoc("privacy", "en", facts))).toContain("they only count over 1 hour, and are deleted by the next day at the latest");
  });

  it("privacy visibility names the admins before saying nobody else has access", () => {
    for (const [locale, admins] of [["fr", "les admins du site"], ["en", "the site’s admins"]] as const) {
      const visibility = legalDoc("privacy", locale, facts).sections.find((s) => s.id === "visibility")!;
      const text = visibility.blocks.flatMap((b) => ("p" in b ? [b.p] : b.list)).join("\n");
      expect(text).toContain(admins);
      expect(text).not.toMatch(/^(personne d’autre|nobody else)/m);
    }
  });

  it("privacy gives the Nominatim rounding from the code", () => {
    expect(flat(legalDoc("privacy", "fr", facts))).toContain("arrondi à 3 décimales");
    expect(flat(legalDoc("privacy", "en", facts))).toContain("rounded to 3 decimals");
  });

  it("the legal notice shows placeholders, the 72 h target and the licence", () => {
    const fr = flat(legalDoc("legal", "fr", facts));
    expect(fr).toContain("[à compléter]");
    expect(fr).toContain("72");
    expect(fr).toContain("AGPL");
    expect(flat(legalDoc("legal", "en", facts))).toContain("[to be completed]");
  });

  it("no document leaks null or undefined", () => {
    for (const locale of LOCALES) {
      for (const kind of Object.keys(REQUIRED_IDS) as LegalKind[]) {
        const text = flat(legalDoc(kind, locale, facts));
        expect(text).not.toContain("null");
        expect(text).not.toContain("undefined");
      }
    }
  });

  it("prints the contact address on the legal notice and the privacy policy", () => {
    const withContact = { ...facts, contactEmail: "bonjour@ricochet.test" };
    for (const locale of LOCALES) {
      expect(flat(legalDoc("legal", locale, withContact))).toContain("bonjour@ricochet.test");
      expect(flat(legalDoc("privacy", locale, withContact))).toContain("bonjour@ricochet.test");
    }
  });

  it("prints the publisher, address and host when they are set", () => {
    const set = { publisher: "Camille Exemple", address: "1 rue de l’Exemple, 68000 Colmar", host: "Hébergeur Exemple", contactEmail: null };
    for (const locale of LOCALES) {
      const text = flat(legalDoc("legal", locale, set));
      expect(text).toContain("Camille Exemple");
      expect(text).toContain("1 rue de l’Exemple, 68000 Colmar");
      expect(text).toContain("Hébergeur Exemple");
    }
  });
});
