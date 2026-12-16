"use client";

import dynamic from "next/dynamic";
import type { MapPoint } from "./journey-map";

const JourneyMap = dynamic(() => import("./journey-map"), {
  ssr: false,
  loading: () => <div className="h-[220px] w-full rounded-[28px] bg-sand" aria-hidden="true" />,
});

export function JourneyMapLazy(props: { points: MapPoint[]; ariaLabel: string; attribution: string }) {
  return <JourneyMap {...props} />;
}
