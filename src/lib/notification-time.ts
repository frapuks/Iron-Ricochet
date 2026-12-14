const TZ = "Europe/Paris";

/** Year, month and day of the Paris calendar. */
function parisDate(d: Date): { year: number; month: number; day: number } {
  const [year, month, day] = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" })
    .format(d)
    .split("-")
    .map(Number);
  return { year, month, day };
}

function dayNumber({ year, month, day }: { year: number; month: number; day: number }): number {
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

export function notificationWhen(createdAt: Date, now: Date, locale: "fr" | "en", justNow: string): string {
  const seconds = Math.floor((now.getTime() - createdAt.getTime()) / 1000);
  if (seconds < 60) return justNow;
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
  if (seconds < 3600) return rtf.format(-Math.floor(seconds / 60), "minute");
  const today = parisDate(now);
  const created = parisDate(createdAt);
  const dayDiff = dayNumber(today) - dayNumber(created);
  if (dayDiff === 0) return rtf.format(-Math.floor(seconds / 3600), "hour");
  if (dayDiff === 1) return rtf.format(-1, "day");
  const sameYear = created.year === today.year;
  return new Intl.DateTimeFormat(locale, {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" as const }),
  }).format(createdAt);
}
