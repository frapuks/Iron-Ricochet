import { describe, expect, it } from "vitest";
import { todayInParis } from "./paris-date";

describe("todayInParis", () => {
  it("rolls over to the next day after 23:00 UTC in winter", () => {
    expect(todayInParis(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });
  it("stays on the same day before the winter rollover", () => {
    expect(todayInParis(new Date("2026-12-31T22:30:00Z"))).toBe("2026-12-31");
  });
  it("uses summer time", () => {
    expect(todayInParis(new Date("2026-07-14T21:59:00Z"))).toBe("2026-07-14");
  });
});
