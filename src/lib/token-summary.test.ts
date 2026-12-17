import { describe, expect, it } from "vitest";
import { summarize } from "./token-summary";
import type { PassageView } from "./token-view-types";

function p(over: Partial<PassageView>): PassageView {
  return {
    id: "x",
    type: "GOOD_DEED",
    date: "2026-03-10",
    locationLabel: "Lyon",
    lat: 0,
    lng: 0,
    receiverName: "Alice",
    giverName: null,
    disputed: false,
    giverVersionClosed: false,
    receiverStory: null,
    giverStory: null,
    originStory: null,
    ...over,
  };
}

describe("summarize", () => {
  it("returns null without passages", () => {
    expect(summarize([])).toBeNull();
  });

  it("leaves a disputed passage out: the holder before it holds the token again", () => {
    const passages = [
      p({ id: "3", date: "2026-05-01", locationLabel: "Brest", receiverName: "Xavier", disputed: true }),
      p({ id: "2", date: "2026-04-01", locationLabel: "Nantes", receiverName: "Bob" }),
      p({ id: "1", type: "ORIGIN", date: "2026-03-10", locationLabel: "Lyon", receiverName: "Alice" }),
    ];
    expect(summarize(passages)).toMatchObject({ goodDeeds: 1, cities: 2, holderName: "Bob", currentCity: "Nantes" });
    expect(summarize([passages[0]])).toBeNull();
  });

  it("counts good deeds and distinct cities, ORIGIN included in cities", () => {
    const passages = [
      p({ id: "4", date: "2026-06-01", locationLabel: "Nantes", receiverName: "Dana" }),
      p({ id: "3", date: "2026-05-01", locationLabel: "Lyon", receiverName: "Cleo" }),
      p({ id: "2", date: "2026-04-01", locationLabel: "Nantes", receiverName: "Bob" }),
      p({ id: "1", type: "ORIGIN", date: "2026-03-10", locationLabel: "Lyon", receiverName: "Alice" }),
    ];
    expect(summarize(passages)).toEqual({
      goodDeeds: 3,
      cities: 2,
      since: "2026-03",
      holderName: "Dana",
      startCity: "Lyon",
      currentCity: "Nantes",
    });
  });

  it("handles an origin-only token", () => {
    const s = summarize([p({ type: "ORIGIN", locationLabel: "Paris", receiverName: "Zoe" })]);
    expect(s).toMatchObject({ goodDeeds: 0, cities: 1, holderName: "Zoe", startCity: "Paris", currentCity: "Paris" });
  });

  it("falls back to the oldest passage when there is no ORIGIN", () => {
    const s = summarize([
      p({ date: "2026-05-01", locationLabel: "B" }),
      p({ date: "2026-02-01", locationLabel: "A" }),
    ]);
    expect(s).toMatchObject({ since: "2026-02", startCity: "A", goodDeeds: 2 });
  });
});
