import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { TimelineRow } from "@/components/token/history";
import { GapRow } from "@/components/token/history-expander";
import { JourneyMapLazy } from "@/components/token/journey-map-lazy";
import type { TokenOfTheMonthView } from "@/lib/month-view-types";
import { MonthBadge } from "./month-badge";
import { MonthCard } from "./month-history";

/** The real map, then the latest shared story and the starting point, drawn as on a token page. */
export function MonthHomeBlock({ view }: { view: TokenOfTheMonthView }) {
  const t = useTranslations("month");
  const tm = useTranslations("token.map");
  const route =
    view.startCity === view.currentCity
      ? t("routeSameCity", { city: view.currentCity })
      : t("route", { start: view.startCity, end: view.currentCity });
  const latest = view.passages.find((p) => p.type !== "ORIGIN" && p.shared);
  const origin = view.passages.find((p) => p.type === "ORIGIN");
  const shown = [latest, origin].filter((p) => p !== undefined);
  // Passages between the two cards (shared or not): the journey is not a direct hop from one to the other.
  const between = latest && origin ? view.passages.indexOf(origin) - view.passages.indexOf(latest) - 1 : 0;
  const cityNames = [...new Set(view.points.map((p) => p.label))];
  return (
    // Indexable home page: keep the consented stories out of search snippets once the month is over.
    <section data-nosnippet="" className="flex flex-col gap-3.5">
      <div>
        <MonthBadge month={view.month} withYear={false} />
      </div>
      <h2 className="font-serif text-[28px] leading-9 font-normal">{t("homeTitle", { route, goodDeeds: view.goodDeeds })}</h2>
      <JourneyMapLazy points={view.points} ariaLabel={tm("aria", { cities: cityNames.join(", ") })} attribution={tm("attribution")} />
      {shown.length > 0 && (
        // Rows spaced as on a token page: the rail breaks around the passages that are not shown.
        <div className="flex flex-col gap-1.5 pt-1">
          {shown.map((p, i) => (
            <div key={p.id} className="flex flex-col gap-1.5">
              {i === 1 && between > 0 && (
                // As on a token page, without the button: the whole journey is on the month page.
                <GapRow>
                  <p className="mb-4 flex h-12 flex-1 items-center justify-center rounded-full bg-soft text-sm font-semibold text-ink">
                    {t("between", { count: between })}
                  </p>
                </GapRow>
              )}
              <TimelineRow origin={p.type === "ORIGIN"} last={i === shown.length - 1}>
                <MonthCard passage={p} loggedIn={null} />
              </TimelineRow>
            </div>
          ))}
        </div>
      )}
      <Button asChild variant="soft" className="h-[52px] text-[15px]">
        <Link href="/token-of-the-month">{t("seeAll")}</Link>
      </Button>
    </section>
  );
}
