"use client";

import type { ComponentProps } from "react";
import dynamic from "next/dynamic";
import type { PlacePicker as PlacePickerComponent } from "./place-picker";

const PlacePicker = dynamic(() => import("./place-picker").then((m) => m.PlacePicker), {
  ssr: false,
  loading: () => <div className="h-[180px] w-full rounded-[20px] bg-[#F0E6E1]" aria-hidden="true" />,
});

export function PlacePickerLazy(props: ComponentProps<typeof PlacePickerComponent>) {
  return <PlacePicker {...props} />;
}
