import { useTranslations } from "next-intl";

const STEPS = [1, 2, 3, 4] as const;

export function HowItWorks() {
  const t = useTranslations("token.how");
  return (
    <section className="flex flex-col gap-4 rounded-[28px] bg-soft px-5 py-6">
      <h2 className="font-serif text-2xl font-normal">{t("title")}</h2>
      <div className="grid grid-cols-2 gap-2.5">
        {STEPS.map((n) => (
          <div key={n} className="flex flex-col gap-1.5 rounded-[20px] bg-white p-3.5">
            <span className="flex size-7 items-center justify-center rounded-full bg-[#FCF2EC] text-[13px] font-bold text-primary">
              {n}
            </span>
            <strong className="text-sm font-semibold">{t(`step${n}Title`)}</strong>
            <span className="text-[13px] leading-[19px] text-ink-muted">{t(`step${n}Text`)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
