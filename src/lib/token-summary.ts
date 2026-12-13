import type { PassageView, TokenSummary } from "./token-view-types";

/**
 * Summarizes a journey. `passages` must be ordered most recent first with the
 * ORIGIN last (as returned by getTokenView). Returns null when empty.
 */
export function summarize(passages: PassageView[]): TokenSummary | null {
  if (passages.length === 0) return null;
  const latest = passages[0];
  const origin = passages.find((p) => p.type === "ORIGIN");
  const oldest = origin ?? passages[passages.length - 1];
  return {
    goodDeeds: passages.filter((p) => p.type !== "ORIGIN").length,
    cities: new Set(passages.map((p) => p.locationLabel)).size,
    since: oldest.date.slice(0, 7),
    holderName: latest.receiverName,
    startCity: oldest.locationLabel,
    currentCity: latest.locationLabel,
  };
}
