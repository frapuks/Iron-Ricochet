import { useFormatter, useTranslations } from "next-intl";
import { nameKind } from "@/lib/display-name";
import type { TokenSummary as Summary } from "@/lib/token-view-types";

export function TokenSummary({ summary, showHolder = true }: { summary: Summary; showHolder?: boolean }) {
  const t = useTranslations("token");
  const format = useFormatter();
  const kind = nameKind(summary.holderName);
  const since = format.dateTime(new Date(`${summary.since}-01T00:00:00Z`), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return (
    <>
      <p className="text-sm text-ink-muted">
        {t("summary", { goodDeeds: summary.goodDeeds, cities: summary.cities, since })}
      </p>
      {showHolder && (
      <span className="inline-flex items-center gap-2 rounded-full bg-[#FCF2EC] py-1.5 pr-3.5 pl-1.5 text-sm">
        <span
          aria-hidden="true"
          className="flex size-[26px] items-center justify-center rounded-full bg-[#BBEED0] text-xs font-bold text-[#204F3A]"
        >
          {typeof summary.holderName === "string" ? Array.from(summary.holderName)[0]?.toUpperCase() : null}
        </span>
        {kind === "anonymous"
          ? t.rich("heldByAnonymous", { strong: (chunks) => <strong className="font-semibold">{chunks}</strong> })
          : t.rich("heldBy", {
          name: typeof summary.holderName === "string" ? summary.holderName : t("masked"),
          strong: (chunks) => <strong className="font-semibold">{chunks}</strong>,
        })}
      </span>
      )}
    </>
  );
}
