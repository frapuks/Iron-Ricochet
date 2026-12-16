import { describe, expect, it } from "vitest";
import { historyRows } from "./history-split";
import type { PassageView } from "./token-view-types";

function passage(id: string, type: PassageView["type"] = "GOOD_DEED"): PassageView {
  return {
    id, type, date: "2026-01-01", locationLabel: "Colmar", lat: 0, lng: 0,
    receiverName: "A", giverName: null, disputed: false, giverVersionClosed: false,
    receiverStory: null, giverStory: null, originStory: null,
  };
}

describe("historyRows", () => {
  const all = [passage("6"), passage("5"), passage("4"), passage("3"), passage("2"), passage("1"), passage("o", "ORIGIN")];
  const shape = (rows: ReturnType<typeof historyRows<PassageView>>) =>
    rows.map((r) => (r.kind === "gap" ? `gap${r.gap}:${r.count}` : `${r.passage.id}${r.gap !== null ? "~" : ""}${r.opensGap ? `@${r.gap}` : ""}`));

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
