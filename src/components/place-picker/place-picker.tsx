"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import {
  initialPlacePickerState,
  placePickerReducer,
  placeValue,
  samePlaceValue,
  type LatLng,
  type Place,
  type PlaceValue,
  type Precision,
} from "@/lib/place-picker-state";
import { PlaceSearch } from "./place-search";

export type { PlaceValue } from "@/lib/place-picker-state";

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
}: {
  value: PlaceValue | null;
  onChange: (value: PlaceValue | null) => void;
}) {
  const t = useTranslations("place");
  const [state, dispatch] = useReducer(placePickerReducer, value, initialPlacePickerState);
  const [searchOpen, setSearchOpen] = useState(() => typeof navigator !== "undefined" && !("geolocation" in navigator));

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
  const derived = placeValue(state);
  useEffect(() => {
    if (samePlaceValue(lastEmitted.current, derived)) return;
    lastEmitted.current = derived;
    onChangeRef.current(derived);
  }, [derived]);

  // Geolocation on mount.
  useEffect(() => {
    if (state.point) return; // restored value: nothing to locate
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

  // Reverse lookup, debounced after moves, aborted when stale.
  const resolvingPoint = state.status === "resolving" ? state.point : null;
  useEffect(() => {
    if (!resolvingPoint) return;
    const controller = new AbortController();
    const delay = immediateReverse.current ? 0 : REVERSE_DEBOUNCE_MS;
    immediateReverse.current = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/places/reverse?lat=${resolvingPoint.lat}&lng=${resolvingPoint.lng}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(String(res.status));
        const place = (await res.json()) as Place | null;
        if (place && place.label) dispatch({ type: "reverseOk", city: place });
        else dispatch({ type: "reverseFailed", reason: "noCity" });
      } catch (error) {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) return;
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
    const map = L.map(el, { zoomControl: true, attributionControl: true }).setView(FRANCE, FRANCE_ZOOM);
    map.attributionControl.setPrefix(false);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: `© <a href="https://www.openstreetmap.org/copyright">${t("attribution")}</a>`,
      maxZoom: 19,
    }).addTo(map);
    map.on("click", (e: L.LeafletMouseEvent) => {
      if (precisionRef.current !== "EXACT") return;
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
    }).addTo(map);
    if (draggable) {
      marker.on("dragend", () => {
        const { lat, lng } = marker.getLatLng();
        immediateReverse.current = false;
        dispatch({ type: "moved", point: { lat, lng } });
      });
    }
    markerRef.current = marker;
    if (!map.getBounds().contains([markerLat, markerLng]) || map.getZoom() < 10) {
      map.setView([markerLat, markerLng], Math.max(map.getZoom(), draggable ? POINT_ZOOM : 11));
    }
  }, [markerLat, markerLng, draggable]);

  const message =
    state.status === "locating"
      ? t("locating")
      : state.status === "resolving"
        ? t("resolving")
        : state.status === "noCity"
          ? t("noCity")
          : state.status === "error"
            ? t("error")
            : null;
  const isProblem = state.status === "noCity" || state.status === "error";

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
      <div role="group" aria-label={t("groupLabel")} className="grid grid-cols-2 gap-1 rounded-full bg-[#F6ECE7] p-1">
        {segment("EXACT", t("exact"))}
        {segment("CITY", t("city"))}
      </div>
      <div className="isolate overflow-hidden rounded-[20px] border border-[#EFE2DC]">
        <div
          ref={mapEl}
          role="application"
          aria-label={state.precision === "EXACT" ? t("mapAriaExact") : t("mapAriaCity")}
          className="h-[180px] w-full bg-[#F0E6E1]"
        />
      </div>
      <p role="status" aria-live="polite" className={message ? cn("text-sm leading-5", isProblem ? "text-error" : "text-ink-muted") : "sr-only"}>
        {message}
      </p>
      {state.precision === "EXACT" ? (
        <p className="text-[13px] leading-[19px] text-ink-muted">{t("hintExact")}</p>
      ) : state.city ? (
        <p className="text-[13px] leading-[19px] text-ink-muted">{t("hintCity", { city: state.city.label })}</p>
      ) : null}
      {searchOpen ? (
        <PlaceSearch
          onPick={(place) => {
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
