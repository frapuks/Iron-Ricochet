import { useTranslations } from "next-intl";

const STEPS = [1, 2, 3, 4] as const;

/** The same « Comment ça marche ? » box on the home page and on a token page. */
export function HowItWorks() {
  const t = useTranslations("howItWorks");
  return (
    <section className="flex flex-col gap-4 rounded-[28px] bg-soft px-5 py-6">
      <h2 className="font-serif text-2xl font-normal">{t("title")}</h2>
      <ol className="grid grid-cols-2 gap-2.5">
        {STEPS.map((n) => (
          <li key={n} className="flex flex-col gap-1.5 rounded-[20px] bg-white p-3.5">
            <span
              aria-hidden="true"
              className="flex size-7 items-center justify-center rounded-full bg-peach text-[13px] font-bold text-primary"
            >
              {n}
            </span>
            <strong className="text-sm font-semibold">{t(`step${n}Title`)}</strong>
            <span className="text-[13px] leading-[19px] text-ink-muted">{t(`step${n}Text`)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
