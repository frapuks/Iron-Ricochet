import type { PassageView } from "./token-view-types";

export const RECENT_COUNT = 4;

export type HistorySplit = {
  /** The most recent passages (never the origin), newest first. */
  recent: PassageView[];
  /** The older passages (never the origin), collapsed by default, newest first. */
  older: PassageView[];
  origin: PassageView | null;
};

/** `passages` is ordered most recent first with the ORIGIN last (as returned by getTokenView). */
export function splitHistory(passages: PassageView[]): HistorySplit {
  const origin = passages.find((p) => p.type === "ORIGIN") ?? null;
  const others = passages.filter((p) => p.type !== "ORIGIN");
  return { recent: others.slice(0, RECENT_COUNT), older: others.slice(RECENT_COUNT), origin };
}
