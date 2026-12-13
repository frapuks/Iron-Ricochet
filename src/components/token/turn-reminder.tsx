import { useTranslations } from "next-intl";

export function TurnReminder() {
  const t = useTranslations("token.turn");
  return (
    <section className="flex flex-col gap-3 rounded-[28px] border border-card-line bg-white p-6 shadow-[0_4px_20px_-2px_rgba(84,62,45,0.06)]">
      <span className="text-xs font-bold tracking-[0.08em] text-[#845000]">{t("label")}</span>
      <h2 className="font-serif text-2xl leading-8 font-normal">{t("title")}</h2>
      <p className="text-sm text-ink-muted">{t("intro")}</p>
      <p className="rounded-2xl bg-[#FCF2EC] px-4 py-3.5 font-serif text-[17px] leading-[26px] italic">
        {t("quote")}
      </p>
    </section>
  );
}
