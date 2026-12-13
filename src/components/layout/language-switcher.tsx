"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { setLocale } from "@/i18n/actions";
import { locales, type Locale } from "@/i18n/config";
import { cn } from "@/lib/utils";

const names: Record<Locale, string> = { fr: "FR – Français", en: "EN – English" };

export function LanguageSwitcher() {
  const t = useTranslations("header");
  const current = useLocale();
  const router = useRouter();

  async function choose(locale: Locale) {
    if (locale === current) return;
    await setLocale(locale);
    router.refresh();
  }

  return (
    <div role="group" aria-label={t("language")} className="flex rounded-full bg-soft p-0.5">
      {locales.map((locale) => {
        const active = locale === current;
        return (
          <button
            key={locale}
            type="button"
            lang={locale}
            aria-label={names[locale]}
            aria-pressed={active}
            onClick={() => choose(locale)}
            className={cn(
              "h-10 min-w-11 rounded-full text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary",
              active ? "bg-white text-primary" : "text-ink-muted",
            )}
          >
            {locale.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
