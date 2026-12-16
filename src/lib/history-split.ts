import type { PassageType } from "./token-view-types";

export type HistoryRow<T> =
  | { kind: "item"; passage: T; collapsible: boolean; /** Index of the gap this item opens, if it is the first of one. */ gapStart: number | null }
  | { kind: "gap"; gap: number; count: number };

/**
 * Rows of the token page history, newest first with the ORIGIN last. Shown at once: the latest
 * passage, the starting point and the viewer's own passages (`mineIds`). Every run of other
 * passages is collapsible and announced by a gap row placed where it sits in the timeline.
 */
export function historyRows<T extends { id: string; type: PassageType }>(passages: T[], mineIds: string[]): HistoryRow<T>[] {
  const origin = passages.find((p) => p.type === "ORIGIN") ?? null;
  const ordered = [...passages.filter((p) => p.type !== "ORIGIN"), ...(origin ? [origin] : [])];
  const kept = (p: T, i: number) => i === 0 || p.type === "ORIGIN" || mineIds.includes(p.id);
  const rows: HistoryRow<T>[] = [];
  let gap = -1;
  ordered.forEach((p, i) => {
    if (kept(p, i)) {
      rows.push({ kind: "item", passage: p, collapsible: false, gapStart: null });
      return;
    }
    const previous = rows.at(-1);
    const opensGap = !(previous?.kind === "item" && previous.collapsible);
    if (opensGap) {
      gap += 1;
      rows.push({ kind: "gap", gap, count: 0 });
    }
    const gapRow = rows.findLast((r) => r.kind === "gap");
    if (gapRow?.kind === "gap") gapRow.count += 1;
    rows.push({ kind: "item", passage: p, collapsible: true, gapStart: opensGap ? gap : null });
  });
  return rows;
}
