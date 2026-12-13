import { describe, expect, it } from "vitest";
import {
  initialPlacePickerState,
  placePickerReducer as reduce,
  placeValue,
  samePlaceValue,
  type PlacePickerAction,
  type PlacePickerState,
} from "./place-picker-state";

const strasbourg = { label: "Strasbourg", lat: 48.58, lng: 7.75 };
const run = (actions: PlacePickerAction[], from: PlacePickerState = initialPlacePickerState()) =>
  actions.reduce(reduce, from);

describe("placePickerReducer", () => {
  it("starts without a value", () => {
    expect(placeValue(initialPlacePickerState())).toBeNull();
  });

  it("geolocation then reverse gives an exact value at the point", () => {
    const s = run([
      { type: "geolocated", point: { lat: 48.5812, lng: 7.7511 } },
      { type: "reverseOk", city: strasbourg },
    ]);
    expect(placeValue(s)).toEqual({ precision: "EXACT", lat: 48.5812, lng: 7.7511, locationLabel: "Strasbourg" });
  });

  it("has no value while reverse is pending", () => {
    const s = run([{ type: "geolocated", point: { lat: 1, lng: 2 } }]);
    expect(s.status).toBe("resolving");
    expect(placeValue(s)).toBeNull();
  });

  it("clears the label on a move until reverse answers", () => {
    const s = run([
      { type: "geolocated", point: { lat: 1, lng: 2 } },
      { type: "reverseOk", city: strasbourg },
      { type: "moved", point: { lat: 3, lng: 4 } },
    ]);
    expect(s.city).toBeNull();
    expect(placeValue(s)).toBeNull();
    const s2 = reduce(s, { type: "reverseOk", city: { label: "Metz", lat: 49.1, lng: 6.17 } });
    expect(placeValue(s2)).toEqual({ precision: "EXACT", lat: 3, lng: 4, locationLabel: "Metz" });
  });

  it("uses the city coordinates, not the marker's, in city mode", () => {
    const s = run([
      { type: "geolocated", point: { lat: 48.5812, lng: 7.7511 } },
      { type: "reverseOk", city: strasbourg },
      { type: "precisionToggled", precision: "CITY" },
    ]);
    expect(placeValue(s)).toEqual({ precision: "CITY", lat: 48.58, lng: 7.75, locationLabel: "Strasbourg" });
  });

  it("ignores moves in city mode and keeps the exact point for the way back", () => {
    const s = run([
      { type: "geolocated", point: { lat: 1, lng: 2 } },
      { type: "reverseOk", city: strasbourg },
      { type: "precisionToggled", precision: "CITY" },
      { type: "moved", point: { lat: 9, lng: 9 } },
    ]);
    expect(s.point).toEqual({ lat: 1, lng: 2 });
    expect(placeValue(reduce(s, { type: "precisionToggled", precision: "EXACT" }))?.lat).toBe(1);
  });

  it("reports a failed reverse as noCity or error with no value", () => {
    const base = run([{ type: "geolocated", point: { lat: 1, lng: 2 } }]);
    expect(reduce(base, { type: "reverseFailed", reason: "noCity" }).status).toBe("noCity");
    const e = reduce(base, { type: "reverseFailed", reason: "error" });
    expect(e.status).toBe("error");
    expect(placeValue(e)).toBeNull();
  });

  it("opens manual mode when geolocation fails, and a search pick gives a value", () => {
    const s = run([{ type: "geolocationFailed" }]);
    expect(s.status).toBe("manual");
    expect(placeValue(s)).toBeNull();
    const picked = reduce(s, { type: "searchPicked", place: strasbourg });
    expect(placeValue(picked)).toEqual({ precision: "EXACT", lat: 48.58, lng: 7.75, locationLabel: "Strasbourg" });
  });

  it("lets a tap place a point after a refusal", () => {
    const s = run([
      { type: "geolocationFailed" },
      { type: "moved", point: { lat: 5, lng: 6 } },
      { type: "reverseOk", city: strasbourg },
    ]);
    expect(placeValue(s)?.lat).toBe(5);
  });

  it("a late geolocation answer does not override a point already chosen", () => {
    const s = run([{ type: "searchPicked", place: strasbourg }, { type: "geolocated", point: { lat: 1, lng: 2 } }]);
    expect(s.point).toEqual({ lat: 48.58, lng: 7.75 });
  });

  it("a late geolocation failure does not reopen manual after a pick", () => {
    const s = run([{ type: "searchPicked", place: strasbourg }, { type: "geolocationFailed" }]);
    expect(s.status).toBe("ready");
  });

  it("a search pick in city mode is a city value", () => {
    const s = run([{ type: "precisionToggled", precision: "CITY" }, { type: "searchPicked", place: strasbourg }]);
    expect(placeValue(s)).toEqual({ precision: "CITY", lat: 48.58, lng: 7.75, locationLabel: "Strasbourg" });
  });

  it("restores state from an existing value", () => {
    const v = { precision: "CITY" as const, lat: 1, lng: 2, locationLabel: "X" };
    expect(placeValue(initialPlacePickerState(v))).toEqual(v);
  });
});

describe("samePlaceValue", () => {
  it("compares by value", () => {
    const a = { precision: "EXACT" as const, lat: 1, lng: 2, locationLabel: "A" };
    expect(samePlaceValue(a, { ...a })).toBe(true);
    expect(samePlaceValue(a, { ...a, lat: 3 })).toBe(false);
    expect(samePlaceValue(null, null)).toBe(true);
    expect(samePlaceValue(a, null)).toBe(false);
  });
});
