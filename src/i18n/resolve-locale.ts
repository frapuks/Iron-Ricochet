import { defaultLocale, isLocale, type Locale } from "./config";

/** Cookie wins if valid; otherwise first supported language of Accept-Language by q; otherwise default. */
export function resolveLocale(cookieValue: string | undefined, acceptLanguage: string | null): Locale {
  if (isLocale(cookieValue)) return cookieValue;
  if (!acceptLanguage) return defaultLocale;

  const candidates = acceptLanguage
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";");
      let q = 1;
      for (const param of params) {
        const [name, value] = param.split("=").map((s) => s.trim());
        if (name === "q") {
          const parsed = Number(value);
          q = Number.isFinite(parsed) ? parsed : 0;
        }
      }
      const base = tag.trim().toLowerCase().split("-")[0];
      return { base, q, index };
    })
    .filter((c) => c.base !== "" && c.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);

  for (const { base } of candidates) {
    if (isLocale(base)) return base;
  }
  return defaultLocale;
}
