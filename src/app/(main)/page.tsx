import { getTranslations } from "next-intl/server";
import { HowItWorks } from "@/components/how-it-works";
import { SiteFooter } from "@/components/layout/site-footer";
import { MonthHomeBlock } from "@/components/month/month-home-block";
import { TokenCodeForm } from "@/components/token-code-form";
import { getContactEmail } from "@/server/legal-facts";
import { getTheme } from "@/server/theme";
import { getTokenOfTheMonthView } from "@/server/token-of-the-month-view";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const t = await getTranslations("home");
  const view = await getTokenOfTheMonthView(new Date());
  return (
    <div className="flex flex-col gap-8 pt-5">
      <h1 className="font-serif text-[40px] leading-[46px] font-normal">{t("title")}</h1>
      <TokenCodeForm id="home-code" />
      <HowItWorks />
      {view && <MonthHomeBlock view={view} />}
      <SiteFooter contactEmail={getContactEmail()} theme={await getTheme()} />
    </div>
  );
}
