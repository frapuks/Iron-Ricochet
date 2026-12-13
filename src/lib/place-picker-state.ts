export type Place = { label: string; lat: number; lng: number };
export type LatLng = { lat: number; lng: number };
export type Precision = "EXACT" | "CITY";
export type PlaceValue = { precision: Precision; lat: number; lng: number; locationLabel: string };

export type PlacePickerStatus = "locating" | "resolving" | "ready" | "noCity" | "error" | "manual";

export type PlacePickerState = {
  precision: Precision;
  point: LatLng | null;
  city: Place | null;
  status: PlacePickerStatus;
};

export type PlacePickerAction =
  | { type: "geolocated"; point: LatLng }
  | { type: "geolocationFailed" }
  | { type: "moved"; point: LatLng }
  | { type: "reverseOk"; city: Place }
  | { type: "reverseFailed"; reason: "noCity" | "error" }
  | { type: "precisionToggled"; precision: Precision }
  | { type: "searchPicked"; place: Place };

export function initialPlacePickerState(value?: PlaceValue | null): PlacePickerState {
  if (value) {
    return {
      precision: value.precision,
      point: { lat: value.lat, lng: value.lng },
      city: { label: value.locationLabel, lat: value.lat, lng: value.lng },
      status: "ready",
    };
  }
  return { precision: "EXACT", point: null, city: null, status: "locating" };
}

export function placePickerReducer(state: PlacePickerState, action: PlacePickerAction): PlacePickerState {
  switch (action.type) {
    case "geolocated":
      // A point already placed by hand or by search wins over a late geolocation answer.
      if (state.point) return state;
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
  }
}

/** The value handed to the form: null until a place with a label exists. */
export function placeValue(state: PlacePickerState): PlaceValue | null {
  const { city, point, precision } = state;
  if (!city || !city.label) return null;
  if (precision === "CITY") return { precision, lat: city.lat, lng: city.lng, locationLabel: city.label };
  if (!point) return null;
  return { precision, lat: point.lat, lng: point.lng, locationLabel: city.label };
}

export function samePlaceValue(a: PlaceValue | null, b: PlaceValue | null): boolean {
  if (a === null || b === null) return a === b;
  return a.precision === b.precision && a.lat === b.lat && a.lng === b.lng && a.locationLabel === b.locationLabel;
}
