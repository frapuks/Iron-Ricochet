"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { setLocale } from "@/i18n/actions";
import { locales, type Locale } from "@/i18n/config";
import { cn } from "@/lib/utils";

const names: Record<Locale, string> = { fr: "FR – Français", en: "EN – English" };
const fullNames: Record<Locale, string> = { fr: "Français", en: "English" };

export function LanguageSwitcher({ variant = "compact" }: { variant?: "compact" | "full" }) {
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
            aria-label={variant === "full" ? fullNames[locale] : names[locale]}
            aria-pressed={active}
            onClick={() => choose(locale)}
            className={cn(
              "h-10 rounded-full text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary",
              variant === "full" ? "px-3.5" : "min-w-11",
              active ? "bg-white text-primary" : "text-ink-muted",
            )}
          >
            {variant === "full" ? fullNames[locale] : locale.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
