import { describe, expect, it } from "vitest";
import { monthStartDate, parisMonth, previousMonth, todayInParis } from "./paris-date";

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

describe("month helpers", () => {
  it("gives the Paris month, across the rollover", () => {
    expect(parisMonth(new Date("2027-01-31T23:30:00Z"))).toBe("2027-02");
    expect(parisMonth(new Date("2026-12-14T10:00:00Z"))).toBe("2026-12");
  });
  it("gives the previous month, across the year", () => {
    expect(previousMonth("2027-01")).toBe("2026-12");
    expect(previousMonth("2027-03")).toBe("2027-02");
  });
  it("gives the first day of a month as a UTC date", () => {
    expect(monthStartDate("2027-02").toISOString()).toBe("2027-02-01T00:00:00.000Z");
  });
});
