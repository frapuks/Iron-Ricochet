import { useTranslations } from "next-intl";
import { LanguageSwitcher } from "@/components/layout/language-switcher";

const rowClass = "flex min-h-11 items-center justify-between gap-3";

/** Display settings of the account: the language (and the theme). */
export function SettingsSection() {
  const t = useTranslations("account");
  return (
    <section className="flex flex-col gap-3.5 rounded-[28px] border border-card-line bg-white p-[22px] shadow-[0_4px_20px_-2px_rgba(84,62,45,0.06)]">
      <h2 className="font-serif text-[22px] font-normal">{t("settings")}</h2>
      <div className={rowClass}>
        <span className="text-sm font-semibold">{t("language")}</span>
        <LanguageSwitcher variant="full" />
      </div>
    </section>
  );
}
