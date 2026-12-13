import { useTranslations } from "next-intl";

export default function Page() {
  const t = useTranslations();
  return (
    <div className="flex flex-col gap-3 pt-5">
      <h1 className="font-serif text-[32px] leading-10 font-normal">{t("notifications.title")}</h1>
      <p className="text-ink-muted">{t("common.comingSoon")}</p>
    </div>
  );
}
