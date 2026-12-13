"use client";

import dynamic from "next/dynamic";
import type { PlaceValue } from "@/lib/place-picker-state";

const PlacePicker = dynamic(() => import("./place-picker").then((m) => m.PlacePicker), {
  ssr: false,
  loading: () => <div className="h-[180px] w-full rounded-[20px] bg-[#F0E6E1]" aria-hidden="true" />,
});

export function PlacePickerLazy(props: { value: PlaceValue | null; onChange: (value: PlaceValue | null) => void }) {
  return <PlacePicker {...props} />;
}
