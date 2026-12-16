import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import type { TokenSummary } from "@/lib/token-view-types";
import type { PassageView } from "@/lib/token-view-types";
import { JourneyMapLazy } from "./journey-map-lazy";

export function JourneyCard({
  passages,
  summary,
  titled = true,
}: {
  /** Most recent first, as returned by getTokenView. */
  passages: PassageView[];
  summary: TokenSummary;
  /** Off at the top of the token page: the map comes before the page title, so it has no heading of its own. */
  titled?: boolean;
}) {
  const t = useTranslations("token.map");
  const chronological = [...passages].reverse();
  const points = chronological.map((p) => ({ lat: p.lat, lng: p.lng, label: p.locationLabel }));
  const cityNames = [...new Set(chronological.map((p) => p.locationLabel))];
  return (
    <Card className="flex flex-col gap-3.5">
      {titled && (
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-[22px] font-normal">{t("title")}</h2>
          <span className="rounded-full bg-soft px-3 py-1 text-[13px] font-semibold text-ink-muted">
            {t("cities", { count: summary.cities })}
          </span>
        </div>
      )}
      <JourneyMapLazy
        points={points}
        ariaLabel={t("aria", { cities: cityNames.join(", ") })}
        attribution={t("attribution")}
      />
      <div className="flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF3F0] px-3 py-1.5 text-[13px] text-[#204F3A]">
          <span className="size-2 rounded-full bg-secondary" />
          {t("start", { city: summary.startCity })}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FCF2EC] px-3 py-1.5 text-[13px] text-[#842410]">
          <span className="size-2 rounded-full bg-primary" />
          {t("today", { city: summary.currentCity })}
        </span>
        {!titled && (
          <span className="rounded-full bg-soft px-3 py-1.5 text-[13px] font-semibold text-ink-muted">
            {t("cities", { count: summary.cities })}
          </span>
        )}
      </div>
    </Card>
  );
}
