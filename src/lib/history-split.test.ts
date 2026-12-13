import { describe, expect, it } from "vitest";
import { splitHistory } from "./history-split";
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
