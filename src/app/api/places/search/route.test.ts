import { beforeEach, describe, expect, it, vi } from "vitest";

// The error classes are taken from the very module instance the route sees.
const h = vi.hoisted(() => ({ searchPlaces: vi.fn(), places: null as null | typeof import("@/server/places") }));
const searchPlaces = h.searchPlaces;
const limit = vi.hoisted(() => ({ takePlacesSlot: vi.fn(() => true) }));
vi.mock("@/server/places-limit", () => limit);
vi.mock("@/lib/device", () => ({ getDeviceId: async () => "dev-1" }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr" }));
vi.mock("@/server/places", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/server/places")>();
  h.places = original;
  return { ...original, searchPlaces: (...args: unknown[]) => searchPlaces(...args) };
});

const { GET } = await import("./route");
const busy = () => new h.places!.PlacesBusyError();

beforeEach(() => {
  searchPlaces.mockReset();
  limit.takePlacesSlot.mockReset();
  limit.takePlacesSlot.mockReturnValue(true);
});

describe("GET /api/places/search", () => {
  it("rejects a too short query with 400 without any lookup", async () => {
    const res = await GET(new Request("http://localhost/api/places/search?q=a"));
    expect(res.status).toBe(400);
    expect(searchPlaces).not.toHaveBeenCalled();
  });

  it("answers 503 when the queue is full", async () => {
    searchPlaces.mockRejectedValue(busy());
    const res = await GET(new Request("http://localhost/api/places/search?q=Lyon"));
    expect(res.status).toBe(503);
  });

  it("passes the request's abort signal to the lookup", async () => {
    searchPlaces.mockResolvedValue([]);
    const request = new Request("http://localhost/api/places/search?q=Lyon");
    const res = await GET(request);
    expect(res.status).toBe(200);
    expect(searchPlaces).toHaveBeenCalledWith("Lyon", "fr", request.signal);
  });

  it("answers 429 with Retry-After when the device is over its limit, without any lookup", async () => {
    limit.takePlacesSlot.mockReturnValue(false);
    const res = await GET(new Request("http://localhost/api/places/search?q=Lyon"));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("60");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ error: "rate_limited" });
    expect(limit.takePlacesSlot).toHaveBeenCalledWith("dev-1");
    expect(searchPlaces).not.toHaveBeenCalled();
  });
});
