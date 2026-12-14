import { describe, expect, it } from "vitest";
import { journeySketch, miniJourney } from "./mini-journey";

describe("miniJourney", () => {
  it("returns null without points", () => {
    expect(miniJourney([])).toBeNull();
  });

  it("centers a single point", () => {
    expect(miniJourney([{ lat: 48, lng: 7 }])).toEqual({ d: "", start: { x: 42, y: 42 }, end: { x: 42, y: 42 } });
    expect(miniJourney([{ lat: 48, lng: 7 }, { lat: 48, lng: 7 }])?.d).toBe("");
  });

  it("puts north up and stays within the padding", () => {
    const r = miniJourney([
      { lat: 48.57, lng: 7.75 },
      { lat: 47.75, lng: 7.34 },
    ])!;
    expect(r.start.y).toBeLessThan(r.end.y);
    for (const v of [r.start.x, r.start.y, r.end.x, r.end.y]) {
      expect(v).toBeGreaterThanOrEqual(14);
      expect(v).toBeLessThanOrEqual(70);
    }
    expect(r.d.startsWith("M")).toBe(true);
  });

  it("centers points sharing a latitude vertically", () => {
    const r = miniJourney([
      { lat: 48, lng: 2 },
      { lat: 48, lng: 5 },
    ])!;
    expect(r.start.y).toBe(42);
    expect(r.end.y).toBe(42);
    expect(r.start.x).toBe(14);
    expect(r.end.x).toBe(70);
  });
});

describe("journeySketch", () => {
  it("returns null without points", () => {
    expect(journeySketch([], 350, 170, 20)).toBeNull();
  });

  it("has no path for a single point", () => {
    const r = journeySketch([{ lat: 48, lng: 7 }], 350, 170, 20);
    expect(r?.d).toBe("");
    expect(r?.dots).toHaveLength(1);
  });

  it("fits three points inside the padded rectangle", () => {
    const r = journeySketch(
      [{ lat: 47.75, lng: 7.33 }, { lat: 48.08, lng: 7.36 }, { lat: 48.57, lng: 7.75 }],
      350, 170, 20,
    );
    expect(r?.dots).toHaveLength(3);
    for (const { x, y } of r!.dots) {
      expect(x).toBeGreaterThanOrEqual(20);
      expect(x).toBeLessThanOrEqual(330);
      expect(y).toBeGreaterThanOrEqual(20);
      expect(y).toBeLessThanOrEqual(150);
    }
    expect(r!.dots[0].y).toBeGreaterThan(r!.dots[2].y);
  });
});
