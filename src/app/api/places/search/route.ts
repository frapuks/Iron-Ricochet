import { getDeviceId } from "@/lib/device";
import { getLocale } from "next-intl/server";
import { takePlacesSlot } from "@/server/places-limit";
import { PlacesAbortedError, PlacesBusyError, PlacesUnavailableError, searchPlaces } from "@/server/places";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2 || q.length > 100) {
    return Response.json({ error: "invalid_query" }, { status: 400, headers });
  }
  if (!takePlacesSlot(await getDeviceId())) {
    return Response.json({ error: "rate_limited" }, { status: 429, headers: { ...headers, "Retry-After": "60" } });
  }
  try {
    const locale = (await getLocale()) === "en" ? "en" : "fr";
    return Response.json(await searchPlaces(q, locale, request.signal), { headers });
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
