"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export type MapPoint = { lat: number; lng: number; label: string };

const START_COLOR = "#396850";
const LATEST_COLOR = "#A13923";
const STEP_COLOR = "#C25138";

/** The map is a picture: nothing in it takes focus, pans or zooms. */
export const STATIC_MAP_OPTIONS: L.MapOptions = {
  dragging: false,
  touchZoom: false,
  doubleClickZoom: false,
  scrollWheelZoom: false,
  boxZoom: false,
  keyboard: false,
  zoomControl: false,
  attributionControl: false,
};

/** `points` are in chronological order (first = starting point, last = latest). */
export default function JourneyMap({
  points,
  ariaLabel,
  attribution,
}: {
  points: MapPoint[];
  ariaLabel: string;
  attribution: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || points.length === 0) return;
    const map = L.map(el, STATIC_MAP_OPTIONS);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(map);

    const latlngs = points.map((p) => L.latLng(p.lat, p.lng));
    if (latlngs.length > 1) {
      L.polyline(latlngs, { color: LATEST_COLOR, weight: 2.5, dashArray: "5 6", interactive: false }).addTo(map);
    }
    points.forEach((p, i) => {
      const isStart = i === 0;
      const isLatest = i === points.length - 1 && points.length > 1;
      const color = isStart ? START_COLOR : isLatest ? LATEST_COLOR : STEP_COLOR;
      L.circleMarker(latlngs[i], {
        radius: isStart || isLatest ? 9 : 5,
        color: "#FFFFFF",
        weight: 2,
        fillColor: color,
        fillOpacity: 1,
        interactive: false,
      }).addTo(map);
    });
    map.fitBounds(L.latLngBounds(latlngs), { padding: [28, 28], maxZoom: 12 });
    return () => {
      map.remove();
    };
  }, [points]);

  return (
    <div className="relative isolate">
      <div ref={ref} role="img" aria-label={ariaLabel} className="isolate h-[220px] w-full rounded-[28px] bg-[#F0E6E1]" />
      <a
        href="https://www.openstreetmap.org/copyright"
        className="absolute right-3 bottom-3 z-[1000] rounded-lg bg-[rgba(255,255,255,0.85)] px-1.5 py-0.5 text-[11px] text-[#57423D]"
      >
        © {attribution}
      </a>
    </div>
  );
}
