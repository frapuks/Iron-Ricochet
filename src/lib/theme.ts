export const themes = ["system", "light", "dark"] as const;
export type Theme = (typeof themes)[number];
export const THEME_COOKIE = "ricochet_theme";
export const THEME_COOKIE_MAX_AGE = 365 * 24 * 3600;

export function isTheme(value: unknown): value is Theme {
  return typeof value === "string" && (themes as readonly string[]).includes(value);
}

/** The class put on <html>: none follows the system preference. */
export function themeClass(theme: Theme): "light" | "dark" | null {
  return theme === "system" ? null : theme;
}
