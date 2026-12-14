import { expect, it } from "vitest";
import { STATIC_MAP_OPTIONS } from "./journey-map";

it("builds a map that cannot be panned, zoomed or focused", () => {
  expect(STATIC_MAP_OPTIONS).toMatchObject({
    dragging: false,
    touchZoom: false,
    doubleClickZoom: false,
    scrollWheelZoom: false,
    boxZoom: false,
    keyboard: false,
    zoomControl: false,
    attributionControl: false,
  });
});
