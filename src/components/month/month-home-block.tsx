import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useNameLabel } from "@/components/token/history";
import type { TokenOfTheMonthView } from "@/lib/month-view-types";
import { JourneySketch } from "./journey-sketch";
import { MonthBadge } from "./month-badge";

export function MonthHomeBlock({ view }: { view: TokenOfTheMonthView }) {
  const t = useTranslations("month");
  const tt = useTranslations("token");
  const format = useFormatter();
  const route =
    view.startCity === view.currentCity
      ? t("routeSameCity", { city: view.currentCity })
      : t("route", { start: view.startCity, end: view.currentCity });
  const nameLabel = useNameLabel();
  const recent = view.passages.filter((p) => p.shared).slice(0, 2);
  return (
    // Indexable home page: keep the consented stories out of search snippets once the month is over.
    <section data-nosnippet="" className="flex flex-col gap-3.5">
      <div>
        <MonthBadge month={view.month} withYear={false} />
      </div>
      <h2 className="font-serif text-[28px] leading-9 font-normal">{t("homeTitle", { route, goodDeeds: view.goodDeeds })}</h2>
      <JourneySketch
        points={view.points}
        ariaLabel={t("homeMapAria", { start: view.startCity, end: view.currentCity })}
      />
      {recent.map((p) => {
        const shared = p.shared!;
        const date = format.dateTime(new Date(`${p.date}T00:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" });
        return (
          <article key={p.id} className="flex flex-col gap-1.5 rounded-3xl border border-card-line bg-white p-[18px]">
            <span className="font-serif text-[19px]">{nameLabel(shared.name)}</span>
            <span className="font-serif text-sm text-ink-muted italic">
              {date} · {p.city}
            </span>
            <p lang={shared.story.language} className="mt-1 text-[15px] leading-6 whitespace-pre-line">
              {tt("history.quote", { text: shared.story.text })}
            </p>
          </article>
        );
      })}
      <Button asChild variant="soft" className="h-[52px] text-[15px]">
        <Link href="/token-of-the-month">{t("seeAll")}</Link>
      </Button>
    </section>
  );
}
