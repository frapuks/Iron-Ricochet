import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { JourneyMapLazy } from "@/components/token/journey-map-lazy";
import { MonthBadge } from "@/components/month/month-badge";
import { MonthHistory } from "@/components/month/month-history";
import { Button } from "@/components/ui/button";
import { getTokenOfTheMonthView } from "@/server/token-of-the-month-view";
import { getViewerIdentity } from "@/server/viewer-identity";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("month");
  return { title: t("title"), robots: { index: false } };
}

export default async function TokenOfTheMonthPage() {
  const t = await getTranslations("month");
  const tm = await getTranslations("token.map");
  const view = await getTokenOfTheMonthView(new Date());

  if (!view) {
    return (
      <div className="flex flex-col items-center gap-5 pt-8 text-center">
        <h1 className="font-serif text-[32px] leading-10 font-normal">{t("title")}</h1>
        <p>{t("empty")}</p>
        <Button asChild variant="soft">
          <Link href="/">{t("backHome")}</Link>
        </Button>
      </div>
    );
  }

  const identity = await getViewerIdentity();
  const route =
    view.startCity === view.currentCity
      ? t("routeSameCity", { city: view.currentCity })
      : t("route", { start: view.startCity, end: view.currentCity });
  const cityNames = [...new Set(view.points.map((p) => p.label))];
  return (
    <div className="flex flex-col gap-6 pt-4">
      <header className="flex flex-col items-center gap-3 text-center">
        <MonthBadge month={view.month} withYear />
        <h1 className="mt-1 font-serif text-[32px] leading-10 font-normal">{route}</h1>
        <p className="text-sm text-ink-muted">{t("summary", { goodDeeds: view.goodDeeds, cities: view.cities })}</p>
      </header>
      <JourneyMapLazy points={view.points} ariaLabel={tm("aria", { cities: cityNames.join(", ") })} attribution={tm("attribution")} />
      <MonthHistory passages={view.passages} loggedIn={identity.user !== null} />
    </div>
  );
}
