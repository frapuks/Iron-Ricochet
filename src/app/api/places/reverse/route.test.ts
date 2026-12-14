import { beforeEach, describe, expect, it, vi } from "vitest";

// The error classes are taken from the very module instance the route sees.
const h = vi.hoisted(() => ({ reversePlace: vi.fn(), places: null as null | typeof import("@/server/places") }));
const reversePlace = h.reversePlace;
const limit = vi.hoisted(() => ({ takePlacesSlot: vi.fn(() => true) }));
vi.mock("@/server/places-limit", () => limit);
vi.mock("@/lib/device", () => ({ getDeviceId: async () => "dev-1" }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr" }));
vi.mock("@/server/places", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/server/places")>();
  h.places = original;
  return { ...original, reversePlace: (...args: unknown[]) => reversePlace(...args) };
});

const { GET } = await import("./route");
const busy = () => new h.places!.PlacesBusyError();

beforeEach(() => {
  reversePlace.mockReset();
  limit.takePlacesSlot.mockReset();
  limit.takePlacesSlot.mockReturnValue(true);
});

describe("GET /api/places/reverse", () => {
  it("rejects out-of-range coordinates with 400 without any lookup", async () => {
    const res = await GET(new Request("http://localhost/api/places/reverse?lat=91&lng=2"));
    expect(res.status).toBe(400);
    expect(reversePlace).not.toHaveBeenCalled();
  });

  it("answers 503 when the queue is full", async () => {
    reversePlace.mockRejectedValue(busy());
    const res = await GET(new Request("http://localhost/api/places/reverse?lat=48.58&lng=7.75"));
    expect(res.status).toBe(503);
  });

  it("passes the request's abort signal to the lookup", async () => {
    reversePlace.mockResolvedValue(null);
    const request = new Request("http://localhost/api/places/reverse?lat=48.58&lng=7.75");
    const res = await GET(request);
    expect(res.status).toBe(200);
    expect(reversePlace).toHaveBeenCalledWith(48.58, 7.75, "fr", request.signal);
  });

  it("answers 429 with Retry-After when the device is over its limit, without any lookup", async () => {
    limit.takePlacesSlot.mockReturnValue(false);
    const res = await GET(new Request("http://localhost/api/places/reverse?lat=48.58&lng=7.75"));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("60");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ error: "rate_limited" });
    expect(limit.takePlacesSlot).toHaveBeenCalledWith("dev-1");
    expect(reversePlace).not.toHaveBeenCalled();
  });
});
