import { describe, expect, it } from "vitest";
import { historyRows, splitHistory } from "./history-split";
import type { PassageView } from "./token-view-types";

function passage(id: string, type: PassageView["type"] = "GOOD_DEED"): PassageView {
  return {
    id, type, date: "2026-01-01", locationLabel: "Colmar", lat: 0, lng: 0,
    receiverName: "A", giverName: null, disputed: false,
    receiverStory: null, giverStory: null, originStory: null,
  };
}

describe("splitHistory", () => {
  it("keeps the 4 most recent, collapses the rest and sets the origin apart", () => {
    const all = [passage("6"), passage("5"), passage("4"), passage("3"), passage("2"), passage("1"), passage("o", "ORIGIN")];
    const s = splitHistory(all);
    expect(s.recent.map((p) => p.id)).toEqual(["6", "5", "4", "3"]);
    expect(s.older.map((p) => p.id)).toEqual(["2", "1"]);
    expect(s.origin?.id).toBe("o");
  });
  it("has nothing to collapse for short journeys", () => {
    const s = splitHistory([passage("1"), passage("o", "ORIGIN")]);
    expect(s.recent.map((p) => p.id)).toEqual(["1"]);
    expect(s.older).toEqual([]);
  });
  it("handles a journey without origin", () => {
    expect(splitHistory([passage("1")]).origin).toBeNull();
  });
});

describe("historyRows", () => {
  const all = [passage("6"), passage("5"), passage("4"), passage("3"), passage("2"), passage("1"), passage("o", "ORIGIN")];
  const shape = (rows: ReturnType<typeof historyRows<PassageView>>) =>
    rows.map((r) => (r.kind === "gap" ? `gap${r.gap}:${r.count}` : `${r.passage.id}${r.collapsible ? "~" : ""}${r.gapStart !== null ? `@${r.gapStart}` : ""}`));

  it("keeps the latest and the origin, and folds the passages in between", () => {
    expect(shape(historyRows(all, []))).toEqual(["6", "gap0:5", "5~@0", "4~", "3~", "2~", "1~", "o"]);
  });
  it("keeps the viewer's own passages in place, with a gap on each side", () => {
    expect(shape(historyRows(all, ["3"]))).toEqual(["6", "gap0:2", "5~@0", "4~", "3", "gap1:2", "2~@1", "1~", "o"]);
  });
  it("has no gap when every passage is kept", () => {
    expect(shape(historyRows([passage("2"), passage("1"), passage("o", "ORIGIN")], ["1"]))).toEqual(["2", "1", "o"]);
    expect(shape(historyRows([passage("o", "ORIGIN")], []))).toEqual(["o"]);
  });
  it("handles a journey without origin", () => {
    expect(shape(historyRows([passage("2"), passage("1")], []))).toEqual(["2", "gap0:1", "1~@0"]);
  });
});
