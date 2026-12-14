import { ImageResponse } from "next/og";
import { BrandIcon } from "@/lib/brand-icon";

const ICONS = [
  { id: "192", size: 192, logoRatio: 0.8, purpose: "any" },
  { id: "512", size: 512, logoRatio: 0.8, purpose: "any" },
  // Maskable icons keep the logo inside the central safe zone.
  { id: "maskable", size: 512, logoRatio: 0.6, purpose: "maskable" },
] as const;

export function generateImageMetadata() {
  return ICONS.map(({ id, size }) => ({ id, size: { width: size, height: size }, contentType: "image/png" }));
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  const wanted = String(await id);
  const icon = ICONS.find((i) => i.id === wanted) ?? ICONS[0];
  return new ImageResponse(<BrandIcon size={icon.size} logoRatio={icon.logoRatio} />, { width: icon.size, height: icon.size });
}
