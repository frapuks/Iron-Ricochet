import { beforeEach, describe, expect, it } from "vitest";
import { __resetPlacesLimitForTests, PLACES_DEVICE_LIMIT, PLACES_WINDOW_MS, takePlacesSlot } from "./places-limit";

beforeEach(() => __resetPlacesLimitForTests());

describe("takePlacesSlot", () => {
  it("allows 30 calls per window and refuses the next", () => {
    for (let i = 0; i < PLACES_DEVICE_LIMIT; i++) expect(takePlacesSlot("d1", 0)).toBe(true);
    expect(takePlacesSlot("d1", 0)).toBe(false);
  });

  it("counts each device apart", () => {
    for (let i = 0; i < PLACES_DEVICE_LIMIT; i++) takePlacesSlot("d1", 0);
    expect(takePlacesSlot("d2", 0)).toBe(true);
  });

  it("frees the slots once the window has passed", () => {
    for (let i = 0; i < PLACES_DEVICE_LIMIT; i++) takePlacesSlot("d1", 0);
    expect(takePlacesSlot("d1", PLACES_WINDOW_MS + 1)).toBe(true);
  });

  it("shares one bucket between cookie-less clients", () => {
    for (let i = 0; i < PLACES_DEVICE_LIMIT; i++) expect(takePlacesSlot(null, 0)).toBe(true);
    expect(takePlacesSlot(null, 0)).toBe(false);
  });
});
