export const themes = ["system", "light", "dark"] as const;
export type Theme = (typeof themes)[number];
export const THEME_COOKIE = "ricochet_theme";
export const THEME_COOKIE_MAX_AGE = 365 * 24 * 3600;
/** Colour of the browser bar on phones, per theme (the page background). */
export const THEME_COLORS = { light: "#FFF8F5", dark: "#1A1412" } as const;

export function isTheme(value: unknown): value is Theme {
  return typeof value === "string" && (themes as readonly string[]).includes(value);
}

/** The class put on <html>: none follows the system preference. */
export function themeClass(theme: Theme): "light" | "dark" | null {
  return theme === "system" ? null : theme;
}
