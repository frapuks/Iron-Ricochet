import { LOCATION_LABEL_MAX } from "./story-input";

export type Place = { label: string; lat: number; lng: number };
export type LatLng = { lat: number; lng: number };
export type Precision = "EXACT" | "CITY";
export type PlaceValue = { precision: Precision; lat: number; lng: number; locationLabel: string };

export type PlacePickerStatus = "locating" | "resolving" | "ready" | "noCity" | "error" | "manual";

export type PlacePickerState = {
  precision: Precision;
  /** The person's own point (geolocated, tapped or dragged, or a picked search result). */
  point: LatLng | null;
  /** A city result from a lookup: its coordinates are the city's, never the person's point. */
  city: Place | null;
  status: PlacePickerStatus;
  /** City name typed by hand, used only while lookups fail (status "error"). */
  typedLabel: string;
};

export type PlacePickerAction =
  | { type: "geolocated"; point: LatLng }
  /** The « Ma position » button: unlike a late `geolocated`, it replaces any point or city, in both modes. */
  | { type: "relocated"; point: LatLng }
  | { type: "geolocationFailed" }
  | { type: "moved"; point: LatLng }
  | { type: "reverseOk"; city: Place }
  | { type: "reverseFailed"; reason: "noCity" | "error" }
  | { type: "precisionToggled"; precision: Precision }
  | { type: "searchPicked"; place: Place }
  | { type: "labelTyped"; label: string };

/**
 * Initial state. `saved` is the picker's own last state (lossless restore). Without it,
 * a bare value is restored without ever mixing up the point and the city: an EXACT value
 * keeps its point and looks its city up again; a CITY value keeps the city and has no point.
 */
export function initialPlacePickerState(value?: PlaceValue | null, saved?: PlacePickerState | null): PlacePickerState {
  if (saved && (value === undefined || samePlaceValue(placeValue(saved), value ?? null))) return saved;
  if (value) {
    if (value.precision === "EXACT") {
      return {
        precision: "EXACT",
        point: { lat: value.lat, lng: value.lng },
        city: null,
        status: "resolving",
        typedLabel: value.locationLabel,
      };
    }
    return {
      precision: "CITY",
      point: null,
      city: { label: value.locationLabel, lat: value.lat, lng: value.lng },
      status: "ready",
      typedLabel: "",
    };
  }
  return { precision: "EXACT", point: null, city: null, status: "locating", typedLabel: "" };
}

export function placePickerReducer(state: PlacePickerState, action: PlacePickerAction): PlacePickerState {
  switch (action.type) {
    case "geolocated":
      // A point or city already chosen (by hand, search or restore) wins over a late answer.
      if (state.point || state.city) return state;
      return { ...state, point: action.point, city: null, status: "resolving" };
    case "relocated":
      return { ...state, point: action.point, city: null, status: "resolving" };
    case "geolocationFailed":
      return state.status === "locating" ? { ...state, status: "manual" } : state;
    case "moved":
      // In city mode the marker is fixed on the city: moving does nothing.
      if (state.precision === "CITY" && state.city) return state;
      return { ...state, point: action.point, city: null, status: "resolving" };
    case "reverseOk":
      return { ...state, city: action.city, status: "ready" };
    case "reverseFailed":
      return { ...state, city: null, status: action.reason };
    case "precisionToggled":
      return { ...state, precision: action.precision };
    case "searchPicked":
      return {
        ...state,
        point: { lat: action.place.lat, lng: action.place.lng },
        city: action.place,
        status: "ready",
      };
    case "labelTyped":
      return { ...state, typedLabel: action.label };
  }
}

/** True while lookups fail and the person may type the city name by hand. */
export function isTypedLabelFallback(state: PlacePickerState): boolean {
  return state.status === "error" && state.point !== null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The value handed to the form: null until a place with a label exists. */
export function placeValue(state: PlacePickerState): PlaceValue | null {
  const { city, point, precision } = state;
  if (isTypedLabelFallback(state) && point) {
    const label = state.typedLabel.trim();
    if (!label || label.length > LOCATION_LABEL_MAX) return null;
    // No city result to use: blur the point to about 1 km so the exact position is never stored.
    if (precision === "CITY") return { precision, lat: round2(point.lat), lng: round2(point.lng), locationLabel: label };
    return { precision, lat: point.lat, lng: point.lng, locationLabel: label };
  }
  if (!city || !city.label) return null;
  if (precision === "CITY") return { precision, lat: city.lat, lng: city.lng, locationLabel: city.label };
  if (!point) return null;
  return { precision, lat: point.lat, lng: point.lng, locationLabel: city.label };
}

export function samePlaceValue(a: PlaceValue | null, b: PlaceValue | null): boolean {
  if (a === null || b === null) return a === b;
  return a.precision === b.precision && a.lat === b.lat && a.lng === b.lng && a.locationLabel === b.locationLabel;
}
