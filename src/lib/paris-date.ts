/** Today's date in Europe/Paris as YYYY-MM-DD. */
export function todayInParis(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Current month in Europe/Paris as YYYY-MM. */
export function parisMonth(now: Date): string {
  return todayInParis(now).slice(0, 7);
}

/** First day of a YYYY-MM month, as the UTC date stored in a `@db.Date` column. */
export function monthStartDate(month: string): Date {
  return new Date(`${month}-01T00:00:00Z`);
}

/** The month before a YYYY-MM month. */
export function previousMonth(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return m === 1 ? `${year - 1}-12` : `${year}-${String(m - 1).padStart(2, "0")}`;
}
