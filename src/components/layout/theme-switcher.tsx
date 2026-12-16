"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { THEME_COLORS, THEME_COOKIE, THEME_COOKIE_MAX_AGE, themeClass, themes, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** Applied at once on <html>, and kept in a cookie so the server renders the same theme next time. */
function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  const cls = themeClass(theme);
  if (cls) root.classList.add(cls);
  // The browser bar too; the server renders the same colours on the next page.
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    const dark = cls ? cls === "dark" : (meta.getAttribute("media") ?? "").includes("dark");
    meta.setAttribute("content", dark ? THEME_COLORS.dark : THEME_COLORS.light);
  });
  const secure = location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=${THEME_COOKIE_MAX_AGE}; samesite=lax${secure}`;
}

export function ThemeSwitcher({ initial }: { initial: Theme }) {
  const t = useTranslations("theme");
  const [current, setCurrent] = useState<Theme>(initial);
  return (
    <div role="group" aria-label={t("label")} className="flex rounded-full bg-soft p-0.5">
      {themes.map((theme) => {
        const active = theme === current;
        return (
          <button
            key={theme}
            type="button"
            aria-pressed={active}
            onClick={() => {
              setCurrent(theme);
              applyTheme(theme);
            }}
            className={cn(
              "h-10 rounded-full px-3 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary",
              active ? "bg-white text-primary" : "text-ink-muted",
            )}
          >
            {t(theme)}
          </button>
        );
      })}
    </div>
  );
}
