"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { MapPoint } from "./journey-map";

function Placeholder() {
  return <div className="h-[220px] w-full rounded-[28px] bg-sand" aria-hidden="true" />;
}

const JourneyMap = dynamic(() => import("./journey-map"), { ssr: false, loading: Placeholder });

/**
 * The journey map, loaded only once it comes near the screen: a page that shows it further down
 * (the home page's token of the month) neither loads Leaflet nor asks OpenStreetMap for tiles
 * for a visitor who never scrolls to it.
 */
export function JourneyMapLazy(props: { points: MapPoint[]; ariaLabel: string; attribution: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: "50px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref}>{near ? <JourneyMap {...props} /> : <Placeholder />}</div>;
}
