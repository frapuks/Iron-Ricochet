import { getTranslations } from "next-intl/server";
import { SiteFooter } from "@/components/layout/site-footer";
import { MonthHomeBlock } from "@/components/month/month-home-block";
import { TokenCodeForm } from "@/components/token-code-form";
import { getContactEmail } from "@/server/legal-facts";
import { getTheme } from "@/server/theme";
import { getTokenOfTheMonthView } from "@/server/token-of-the-month-view";

const STEPS = ["1", "2", "3", "4"] as const;

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const t = await getTranslations("home");
  const view = await getTokenOfTheMonthView(new Date());
  return (
    <div className="flex flex-col gap-8 pt-5">
      <h1 className="font-serif text-[40px] leading-[46px] font-normal">{t("title")}</h1>
      <TokenCodeForm id="home-code" />
      <section className="flex flex-col gap-4 rounded-[28px] bg-soft px-5 py-6">
        <h2 className="font-serif text-2xl font-normal">{t("howItWorksTitle")}</h2>
        <ol className="grid grid-cols-2 gap-2.5">
          {STEPS.map((step) => (
            <li key={step} className="flex flex-col gap-1.5 rounded-[20px] bg-white p-3.5">
              <span
                aria-hidden="true"
                className="flex size-7 items-center justify-center rounded-full bg-peach text-[13px] font-bold text-primary"
              >
                {step}
              </span>
              <strong className="text-sm font-semibold">{t(`steps.${step}`)}</strong>
            </li>
          ))}
        </ol>
      </section>
      {view && <MonthHomeBlock view={view} />}
      <SiteFooter contactEmail={getContactEmail()} theme={await getTheme()} />
    </div>
  );
}
