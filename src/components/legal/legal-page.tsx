import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { defaultLocale, isLocale } from "@/i18n/config";
import { legalDoc } from "@/legal";
import type { LegalDoc, LegalKind } from "@/legal/types";
import { readLegalFacts } from "@/server/legal-facts";

const KINDS: LegalKind[] = ["legal", "privacy", "terms"];
const HREF: Record<LegalKind, string> = { legal: "/legal", privacy: "/privacy", terms: "/terms" };

/** The document in the request locale, with the owner facts read from the environment at request time. */
export async function getLegalDoc(kind: LegalKind): Promise<LegalDoc> {
  const locale = await getLocale();
  return legalDoc(kind, isLocale(locale) ? locale : defaultLocale, readLegalFacts());
}

export async function LegalPage({ kind, doc }: { kind: LegalKind; doc: LegalDoc }) {
  const t = await getTranslations("legal");
  const format = await getFormatter();
  const date = format.dateTime(new Date(`${doc.updated}T12:00:00Z`), { dateStyle: "long", timeZone: "UTC" });
  return (
    <article className="flex flex-col gap-12 pt-5 pb-4">
      <header className="flex flex-col gap-2">
        <h1 className="font-serif text-[32px] leading-10 font-normal">{doc.title}</h1>
        <p className="text-sm text-ink-muted">{t("updated", { date })}</p>
      </header>
      {doc.sections.map((section) => (
        <section key={section.id} id={section.id} className="flex flex-col gap-3 text-base leading-relaxed">
          <h2 className="font-serif text-2xl font-normal">{section.heading}</h2>
          {section.blocks.map((block, i) =>
            "p" in block ? (
              <p key={i}>{block.p}</p>
            ) : (
              <ul key={i} className="flex list-disc flex-col gap-2 pl-5">
                {block.list.map((item, j) => (
                  <li key={j}>{item}</li>
                ))}
              </ul>
            ),
          )}
        </section>
      ))}
      <ul className="flex flex-col items-start">
        {KINDS.filter((k) => k !== kind).map((k) => (
          <li key={k}>
            <Link href={HREF[k]} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-2">
              {t(`links.${k}`)}
            </Link>
          </li>
        ))}
      </ul>
    </article>
  );
}
