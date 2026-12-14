const TZ = "Europe/Paris";

function parisDayNumber(d: Date): number {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" })
    .format(d)
    .split("-")
    .map(Number);
  return Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86_400_000;
}

export function notificationWhen(createdAt: Date, now: Date, locale: "fr" | "en", justNow: string): string {
  const seconds = Math.floor((now.getTime() - createdAt.getTime()) / 1000);
  if (seconds < 60) return justNow;
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
  if (seconds < 3600) return rtf.format(-Math.floor(seconds / 60), "minute");
  const dayDiff = parisDayNumber(now) - parisDayNumber(createdAt);
  if (dayDiff === 0) return rtf.format(-Math.floor(seconds / 3600), "hour");
  if (dayDiff === 1) return rtf.format(-1, "day");
  const sameYear = createdAt.getUTCFullYear() === now.getUTCFullYear();
  return new Intl.DateTimeFormat(locale, {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" as const }),
  }).format(createdAt);
}
