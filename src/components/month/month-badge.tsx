import { useFormatter, useTranslations } from "next-intl";

/** `month` is YYYY-MM. */
export function MonthBadge({ month, withYear }: { month: string; withYear: boolean }) {
  const t = useTranslations("month");
  const format = useFormatter();
  const label = format.dateTime(new Date(`${month}-01T00:00:00Z`), {
    month: "long",
    ...(withYear ? { year: "numeric" as const } : {}),
    timeZone: "UTC",
  });
  return (
    <span className="rounded-full bg-[#FFDDBA] px-3.5 py-1.5 text-xs font-bold tracking-[0.06em] text-[#673D00] uppercase">
      {t("badge", { month: label })}
    </span>
  );
}
