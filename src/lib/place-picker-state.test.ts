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

  it("the « Ma position » button replaces a chosen point, even in city mode", () => {
    const s = run([
      { type: "searchPicked", place: strasbourg },
      { type: "precisionToggled", precision: "CITY" },
      { type: "relocated", point: { lat: 1, lng: 2 } },
    ]);
    expect(s).toMatchObject({ point: { lat: 1, lng: 2 }, city: null, status: "resolving" });
    expect(placeValue(s)).toBeNull();
    const done = reduce(s, { type: "reverseOk", city: { label: "Colmar", lat: 48.08, lng: 7.36 } });
    expect(placeValue(done)).toEqual({ precision: "CITY", lat: 48.08, lng: 7.36, locationLabel: "Colmar" });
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

describe("restoring a value (C2)", () => {
  it("an EXACT value toggled to CITY never emits the exact point as the city", () => {
    const v = { precision: "EXACT" as const, lat: 48.5812, lng: 7.7511, locationLabel: "Strasbourg" };
    const s = reduce(initialPlacePickerState(v), { type: "precisionToggled", precision: "CITY" });
    const out = placeValue(s);
    if (out !== null) {
      expect(out.lat).not.toBe(v.lat);
      expect(out.lng).not.toBe(v.lng);
    }
    // A fresh reverse lookup then gives the city's own coordinates.
    const resolved = reduce(s, { type: "reverseOk", city: strasbourg });
    expect(placeValue(resolved)).toEqual({ precision: "CITY", lat: 48.58, lng: 7.75, locationLabel: "Strasbourg" });
  });

  it("a CITY value toggled to EXACT never emits the city centre as the exact point", () => {
    const v = { precision: "CITY" as const, lat: 48.58, lng: 7.75, locationLabel: "Strasbourg" };
    const s = reduce(initialPlacePickerState(v), { type: "precisionToggled", precision: "EXACT" });
    const out = placeValue(s);
    if (out !== null) expect([out.lat, out.lng]).not.toEqual([v.lat, v.lng]);
    // Placing a point by hand then gives an exact value at that point.
    const moved = run([
      { type: "moved", point: { lat: 48.6, lng: 7.8 } },
      { type: "reverseOk", city: strasbourg },
    ], s);
    expect(placeValue(moved)).toEqual({ precision: "EXACT", lat: 48.6, lng: 7.8, locationLabel: "Strasbourg" });
  });

  it("a restored CITY value is not replaced by a late geolocation", () => {
    const v = { precision: "CITY" as const, lat: 48.58, lng: 7.75, locationLabel: "Strasbourg" };
    const s = reduce(initialPlacePickerState(v), { type: "geolocated", point: { lat: 1, lng: 2 } });
    expect(placeValue(s)).toEqual(v);
  });

  it("a saved picker state is restored losslessly", () => {
    const saved = run([
      { type: "geolocated", point: { lat: 48.5812, lng: 7.7511 } },
      { type: "reverseOk", city: strasbourg },
    ]);
    const restored = initialPlacePickerState(placeValue(saved), saved);
    expect(restored).toEqual(saved);
    expect(placeValue(reduce(restored, { type: "precisionToggled", precision: "CITY" }))).toEqual({
      precision: "CITY",
      lat: 48.58,
      lng: 7.75,
      locationLabel: "Strasbourg",
    });
  });
});

describe("typed city name when lookups fail (I4)", () => {
  const failed = () =>
    run([
      { type: "geolocated", point: { lat: 48.58123, lng: 7.75189 } },
      { type: "reverseFailed", reason: "error" },
    ]);

  it("a typed label next to the point completes the value", () => {
    const s = reduce(failed(), { type: "labelTyped", label: "  Strasbourg  " });
    expect(placeValue(s)).toEqual({ precision: "EXACT", lat: 48.58123, lng: 7.75189, locationLabel: "Strasbourg" });
  });

  it("stays incomplete with a blank or too long label", () => {
    expect(placeValue(reduce(failed(), { type: "labelTyped", label: "   " }))).toBeNull();
    expect(placeValue(reduce(failed(), { type: "labelTyped", label: "x".repeat(121) }))).toBeNull();
  });

  it("rounds the point to 2 decimals in city mode", () => {
    const s = run(
      [
        { type: "labelTyped", label: "Strasbourg" },
        { type: "precisionToggled", precision: "CITY" },
      ],
      failed(),
    );
    expect(placeValue(s)).toEqual({ precision: "CITY", lat: 48.58, lng: 7.75, locationLabel: "Strasbourg" });
  });

  it("a successful lookup after a move takes over from the typed label", () => {
    const s = run(
      [
        { type: "labelTyped", label: "Typed" },
        { type: "moved", point: { lat: 3, lng: 4 } },
      ],
      failed(),
    );
    expect(placeValue(s)).toBeNull();
    expect(placeValue(reduce(s, { type: "reverseOk", city: strasbourg }))?.locationLabel).toBe("Strasbourg");
  });

  it("ignores a typed label outside the failed-lookup fallback", () => {
    const s = run([
      { type: "geolocated", point: { lat: 1, lng: 2 } },
      { type: "labelTyped", label: "Typed" },
    ]);
    expect(placeValue(s)).toBeNull();
  });
});
