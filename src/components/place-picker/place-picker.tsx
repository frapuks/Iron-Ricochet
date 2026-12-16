"use client";

import { useEffect, useId, useReducer, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  initialPlacePickerState,
  isTypedLabelFallback,
  placePickerReducer,
  placeValue,
  samePlaceValue,
  type LatLng,
  type Place,
  type PlacePickerState,
  type PlaceValue,
  type Precision,
} from "@/lib/place-picker-state";
import { fetchPlaces } from "@/lib/places-fetch";
import { LOCATION_LABEL_MAX } from "@/lib/story-input";
import { PlaceSearch } from "./place-search";

export type { PlacePickerState, PlaceValue } from "@/lib/place-picker-state";

const FRANCE: [number, number] = [46.6, 2.4];
const FRANCE_ZOOM = 5;
const POINT_ZOOM = 13;
const REVERSE_DEBOUNCE_MS = 1000;

const markerIcon = () =>
  L.divIcon({
    className: "",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: '<span style="display:block;width:28px;height:28px;box-sizing:border-box;border-radius:9999px;background:#A13923;border:4px solid #FFFFFF;box-shadow:0 1px 6px rgba(31,27,24,0.45)"></span>',
  });

export function PlacePicker({
  value,
  onChange,
  savedState,
  onStateChange,
}: {
  value: PlaceValue | null;
  onChange: (value: PlaceValue | null) => void;
  /** The picker's last state, so a remount restores the point and the city without mixing them up. */
  savedState?: PlacePickerState | null;
  onStateChange?: (state: PlacePickerState) => void;
}) {
  const t = useTranslations("place");
  const typedLabelId = useId();
  const [state, dispatch] = useReducer(placePickerReducer, null, () => initialPlacePickerState(value, savedState));
  const canLocate = typeof navigator !== "undefined" && "geolocation" in navigator;
  const [relocating, setRelocating] = useState(false);
  const [relocateFailed, setRelocateFailed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(
    () => (typeof navigator !== "undefined" && !("geolocation" in navigator)) || state.status === "manual",
  );

  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const precisionRef = useRef<Precision>(state.precision);
  const immediateReverse = useRef(false);

  // Emit the derived value only when it changes by value.
  const onChangeRef = useRef(onChange);
  const lastEmitted = useRef<PlaceValue | null>(value);
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  const onStateChangeRef = useRef(onStateChange);
  useEffect(() => {
    onStateChangeRef.current = onStateChange;
  });
  useEffect(() => {
    onStateChangeRef.current?.(state);
  }, [state]);
  const derived = placeValue(state);
  useEffect(() => {
    if (samePlaceValue(lastEmitted.current, derived)) return;
    lastEmitted.current = derived;
    onChangeRef.current(derived);
  }, [derived]);

  // Geolocation on mount.
  useEffect(() => {
    if (state.point || state.city) return; // restored value: nothing to locate
    if (!("geolocation" in navigator)) {
      dispatch({ type: "geolocationFailed" });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        immediateReverse.current = true;
        dispatch({ type: "geolocated", point: { lat: pos.coords.latitude, lng: pos.coords.longitude } });
      },
      () => {
        dispatch({ type: "geolocationFailed" });
        setSearchOpen(true);
      },
      { timeout: 10_000, maximumAge: 60_000 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  function relocate() {
    setRelocating(true);
    setRelocateFailed(false);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setRelocating(false);
        const point = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        immediateReverse.current = true;
        dispatch({ type: "relocated", point });
        mapRef.current?.setView([point.lat, point.lng], Math.max(mapRef.current.getZoom(), POINT_ZOOM));
      },
      () => {
        setRelocating(false);
        setRelocateFailed(true);
      },
      { timeout: 10_000, maximumAge: 0 },
    );
  }

  // Reverse lookup, debounced after moves, aborted when stale.
  const resolvingPoint = state.status === "resolving" ? state.point : null;
  useEffect(() => {
    if (!resolvingPoint) return;
    const controller = new AbortController();
    const delay = immediateReverse.current ? 0 : REVERSE_DEBOUNCE_MS;
    immediateReverse.current = false;
    const timer = setTimeout(async () => {
      try {
        const place = await fetchPlaces<Place | null>(
          `/api/places/reverse?lat=${resolvingPoint.lat}&lng=${resolvingPoint.lng}`,
          controller.signal,
        );
        if (place && place.label) dispatch({ type: "reverseOk", city: place });
        else dispatch({ type: "reverseFailed", reason: "noCity" });
      } catch {
        if (controller.signal.aborted) return;
        dispatch({ type: "reverseFailed", reason: "error" });
      }
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [resolvingPoint]);

  // Map creation.
  useEffect(() => {
    const el = mapEl.current;
    if (!el) return;
    const map = L.map(el, { zoomControl: false, attributionControl: true }).setView(FRANCE, FRANCE_ZOOM);
    map.attributionControl.setPrefix(false);
    // Leaflet's own control is named in English; its buttons also get a full tap size (globals.css).
    L.control.zoom({ zoomInTitle: t("zoomIn"), zoomOutTitle: t("zoomOut") }).addTo(map);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: `© <a href="https://www.openstreetmap.org/copyright">${t("attribution")}</a>`,
      maxZoom: 19,
    }).addTo(map);
    map.on("click", (e: L.LeafletMouseEvent) => {
      if (precisionRef.current !== "EXACT") return;
      // A point chosen by hand replaces the « Ma position » that failed.
      setRelocateFailed(false);
      immediateReverse.current = false;
      dispatch({ type: "moved", point: { lat: e.latlng.lat, lng: e.latlng.lng } });
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- map is created once
  }, []);

  // Marker sync: on the point in exact mode, on the city in city mode.
  useEffect(() => {
    precisionRef.current = state.precision;
  }, [state.precision]);
  const markerPos: LatLng | null = state.precision === "CITY" && state.city ? state.city : state.point;
  const markerLat = markerPos?.lat;
  const markerLng = markerPos?.lng;
  const draggable = state.precision === "EXACT";
  const markerTitle = t("marker");
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markerRef.current?.remove();
    markerRef.current = null;
    if (markerLat === undefined || markerLng === undefined) return;
    const marker = L.marker([markerLat, markerLng], {
      draggable,
      icon: markerIcon(),
      keyboard: draggable,
      // Named for screen readers: when draggable, Leaflet makes it a focusable button.
      title: markerTitle,
    }).addTo(map);
    if (draggable) {
      marker.on("dragend", () => {
        const { lat, lng } = marker.getLatLng();
        // A point chosen by hand replaces the « Ma position » that failed.
        setRelocateFailed(false);
        immediateReverse.current = false;
        dispatch({ type: "moved", point: { lat, lng } });
      });
    }
    markerRef.current = marker;
    if (!map.getBounds().contains([markerLat, markerLng]) || map.getZoom() < 10) {
      map.setView([markerLat, markerLng], Math.max(map.getZoom(), draggable ? POINT_ZOOM : 11));
    }
  }, [markerLat, markerLng, draggable, markerTitle]);

  const message =
    state.status === "locating" || relocating
      ? t("locating")
      : relocateFailed
        ? t("locateFailed")
      : state.status === "resolving"
        ? t("resolving")
        : state.status === "noCity"
          ? t("noCity")
          : state.status === "error"
            ? t("error")
            : null;
  const isProblem = state.status === "noCity" || state.status === "error" || (relocateFailed && !relocating);

  const segment = (precision: Precision, label: string) => {
    const active = state.precision === precision;
    return (
      <button
        type="button"
        aria-pressed={active}
        onClick={() => dispatch({ type: "precisionToggled", precision })}
        className={cn(
          "h-11 rounded-full text-sm font-semibold",
          active ? "bg-white text-primary shadow-sm" : "text-ink-muted",
        )}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-[15px] font-semibold">{t("title")}</span>
      <div role="group" aria-label={t("groupLabel")} className="grid grid-cols-2 gap-1 rounded-full bg-soft p-1">
        {segment("EXACT", t("exact"))}
        {segment("CITY", t("city"))}
      </div>
      <div className="relative isolate overflow-hidden rounded-[20px] border border-card-line">
        <div
          ref={mapEl}
          role="application"
          aria-label={state.precision === "EXACT" ? t("mapAriaExact") : t("mapAriaCity")}
          className="place-picker-map h-[180px] w-full bg-sand"
        />
        {canLocate && (
          <button
            type="button"
            onClick={relocate}
            disabled={relocating}
            className="absolute top-2.5 right-2.5 z-[1000] flex h-11 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-semibold text-primary shadow-[0_1px_6px_rgba(31,27,24,0.25)] outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            </svg>
            {t("locate")}
          </button>
        )}
      </div>
      <p role="status" aria-live="polite" className={message ? cn("text-sm leading-5", isProblem ? "text-error" : "text-ink-muted") : "sr-only"}>
        {message}
      </p>
      {isTypedLabelFallback(state) ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor={typedLabelId} className="text-[15px]">
            {t("typedLabel")}
          </Label>
          <Input
            id={typedLabelId}
            type="text"
            autoComplete="address-level2"
            maxLength={LOCATION_LABEL_MAX}
            value={state.typedLabel}
            onChange={(e) => dispatch({ type: "labelTyped", label: e.target.value })}
          />
        </div>
      ) : null}
      {state.precision === "EXACT" ? (
        <p className="text-[13px] leading-[19px] text-ink-muted">{t("hintExact")}</p>
      ) : state.city ? (
        <p className="text-[13px] leading-[19px] text-ink-muted">{t("hintCity", { city: state.city.label })}</p>
      ) : null}
      {searchOpen ? (
        <PlaceSearch
          onPick={(place) => {
            // A point chosen by hand replaces the « Ma position » that failed.
            setRelocateFailed(false);
            immediateReverse.current = false;
            dispatch({ type: "searchPicked", place });
          }}
        />
      ) : (
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="min-h-11 self-start text-[15px] font-semibold text-primary underline underline-offset-4"
        >
          {t("searchLink")}
        </button>
      )}
    </div>
  );
}
