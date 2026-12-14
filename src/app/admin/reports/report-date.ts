import type { getFormatter } from "next-intl/server";

type Formatter = Awaited<ReturnType<typeof getFormatter>>;

const TWO_DAYS_MS = 48 * 60 * 60 * 1000;

/** Relative under 48 h (« il y a 3 h »), else a short day and month. */
export function queueDate(format: Formatter, date: Date, now: Date): string {
  if (now.getTime() - date.getTime() < TWO_DAYS_MS) return format.relativeTime(date, now);
  return format.dateTime(date, { day: "numeric", month: "short" });
}

export function longDate(format: Formatter, date: Date | string): string {
  // A "YYYY-MM-DD" calendar date is read as UTC midnight: format it in UTC so it never shifts a day.
  return format.dateTime(typeof date === "string" ? new Date(date) : date, {
    ...(typeof date === "string" ? { timeZone: "UTC" } : {}),
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
