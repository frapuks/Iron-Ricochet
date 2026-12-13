import { getFormatter, getTranslations } from "next-intl/server";

export async function BlockedNotice({ until }: { until: Date }) {
  const t = await getTranslations("token.blocked");
  const format = await getFormatter();
  const time = format.dateTime(until, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return (
    <div className="flex flex-col items-center gap-3 pt-6 text-center">
      <h1 className="font-serif text-[32px] leading-10 font-normal">{t("title")}</h1>
      <p className="text-ink-muted">{t("body", { time })}</p>
    </div>
  );
}
