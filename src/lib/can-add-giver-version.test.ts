import { describe, expect, it } from "vitest";
import { canAddGiverVersion } from "./can-add-giver-version";

const base = { id: "p1", giverStory: null, disputed: false, giverVersionClosed: false };

describe("canAddGiverVersion", () => {
  it("allows a given passage without giver story", () => {
    expect(canAddGiverVersion(base, ["p1"])).toBe(true);
  });
  it("refuses a passage not given by the viewer", () => {
    expect(canAddGiverVersion(base, ["p2"])).toBe(false);
    expect(canAddGiverVersion(base, [])).toBe(false);
  });
  it("refuses when a giver story exists, even masked", () => {
    expect(canAddGiverVersion({ ...base, giverStory: { hidden: true, id: "h" } }, ["p1"])).toBe(false);
  });
  it("refuses a disputed passage", () => {
    expect(canAddGiverVersion({ ...base, disputed: true }, ["p1"])).toBe(false);
  });
  it("refuses once moderation removed the giver's version", () => {
    expect(canAddGiverVersion({ ...base, giverVersionClosed: true }, ["p1"])).toBe(false);
  });
});
