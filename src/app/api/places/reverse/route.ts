import { getDeviceId } from "@/lib/device";
import { getLocale } from "next-intl/server";
import { takePlacesSlot } from "@/server/places-limit";
import { PlacesAbortedError, PlacesBusyError, PlacesUnavailableError, reversePlace } from "@/server/places";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

function parse(value: string | null, min: number, max: number): number | null {
  if (value === null || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const lat = parse(params.get("lat"), -90, 90);
  const lng = parse(params.get("lng"), -180, 180);
  if (lat === null || lng === null) {
    return Response.json({ error: "invalid_coordinates" }, { status: 400, headers });
  }
  if (!takePlacesSlot(await getDeviceId())) {
    return Response.json({ error: "rate_limited" }, { status: 429, headers: { ...headers, "Retry-After": "60" } });
  }
  try {
    const locale = (await getLocale()) === "en" ? "en" : "fr";
    return Response.json(await reversePlace(lat, lng, locale, request.signal), { headers });
  } catch (error) {
    if (
      error instanceof PlacesBusyError ||
      error instanceof PlacesUnavailableError ||
      // The browser gave up: nobody reads this answer.
      error instanceof PlacesAbortedError
    ) {
      return Response.json({ error: "unavailable" }, { status: 503, headers });
    }
    throw error;
  }
}
