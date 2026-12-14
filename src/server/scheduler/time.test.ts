import { describe, expect, it } from "vitest";
import { assertValidSlot, nextRunAt, previousRunAt, slotKey } from "./time";

const daily = { hour: 8, minute: 0 };
const iso = (d: Date) => d.toISOString();

describe("nextRunAt", () => {
  it("returns today's slot when it is still ahead", () => {
    expect(iso(nextRunAt(new Date("2026-12-14T06:59:00Z"), daily))).toBe("2026-12-14T07:00:00.000Z");
  });
  it("is strictly after now", () => {
    expect(iso(nextRunAt(new Date("2026-12-14T07:00:00Z"), daily))).toBe("2026-12-15T07:00:00.000Z");
  });
  it("follows summer time", () => {
    expect(iso(nextRunAt(new Date("2026-07-01T05:00:00Z"), daily))).toBe("2026-07-01T06:00:00.000Z");
  });
  it("crosses the spring DST change", () => {
    expect(iso(nextRunAt(new Date("2026-03-28T08:00:00Z"), daily))).toBe("2026-03-29T06:00:00.000Z");
  });
  it("crosses the autumn DST change", () => {
    expect(iso(nextRunAt(new Date("2026-10-24T07:00:00Z"), daily))).toBe("2026-10-25T07:00:00.000Z");
  });
  it("handles a monthly slot", () => {
    const monthly = { hour: 8, minute: 0, dayOfMonth: 1 };
    const at = nextRunAt(new Date("2026-12-14T10:00:00Z"), monthly);
    expect(iso(at)).toBe("2027-01-01T07:00:00.000Z");
    expect(slotKey(at, monthly)).toBe("2027-01");
  });
});

describe("previousRunAt", () => {
  it("returns the slot of today when reached", () => {
    expect(iso(previousRunAt(new Date("2026-12-14T08:00:00Z"), daily))).toBe("2026-12-14T07:00:00.000Z");
  });
  it("returns yesterday's slot before it", () => {
    expect(iso(previousRunAt(new Date("2026-12-14T06:00:00Z"), daily))).toBe("2026-12-13T07:00:00.000Z");
  });
  it("includes now itself", () => {
    expect(iso(previousRunAt(new Date("2026-12-14T07:00:00Z"), daily))).toBe("2026-12-14T07:00:00.000Z");
  });
});

describe("slotKey", () => {
  it("uses the Paris date for a daily slot", () => {
    expect(slotKey(new Date("2026-12-14T23:30:00Z"), daily)).toBe("2026-12-15");
  });
});

describe("assertValidSlot", () => {
  it("accepts a valid slot", () => {
    expect(() => assertValidSlot({ hour: 8, minute: 0, dayOfMonth: 28 })).not.toThrow();
  });
  it.each([
    { hour: 8, minute: 0, dayOfMonth: 29 },
    { hour: 8, minute: 0, dayOfMonth: 0 },
    { hour: 24, minute: 0 },
    { hour: 8, minute: 60 },
    { hour: 8.5, minute: 0 },
  ])("rejects %j", (slot) => {
    expect(() => assertValidSlot(slot)).toThrow(RangeError);
  });
});
