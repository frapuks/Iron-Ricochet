import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PlacesBusyError,
  PlacesUnavailableError,
  __resetPlacesForTests,
  __waitingForTests,
  reversePlace,
  searchPlaces,
} from "./places";

function ok(body: unknown) {
  return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
}

describe("places", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    __resetPlacesForTests();
    fetchMock = vi.fn(() => ok([]));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("sends featureType, accept-language and the User-Agent", async () => {
    const p = searchPlaces("Lyon", "en");
    await vi.advanceTimersByTimeAsync(0);
    await p;
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/search?");
    expect(String(url)).toContain("featureType=settlement");
    expect(String(url)).toContain("accept-language=en");
    expect(String(url)).toContain("q=Lyon");
    expect(init.headers["User-Agent"]).toMatch(/^Ricochet/);
  });

  it("starts two upstream requests at least 1000 ms apart", async () => {
    const starts: number[] = [];
    fetchMock.mockImplementation(() => {
      starts.push(Date.now());
      return ok([]);
    });
    const a = searchPlaces("aa", "fr");
    const b = searchPlaces("bb", "fr");
    await vi.advanceTimersByTimeAsync(3000);
    await Promise.all([a, b]);
    expect(starts).toHaveLength(2);
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(1000);
  });

  it("throws busy for the 21st waiting call", async () => {
    const calls = Array.from({ length: 20 }, (_, i) => searchPlaces(`q${i}`, "fr"));
    await expect(searchPlaces("overflow", "fr")).rejects.toBeInstanceOf(PlacesBusyError);
    await vi.advanceTimersByTimeAsync(25000);
    await Promise.all(calls);
  });

  it("times out after 5 s as unavailable", async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    );
    const p = searchPlaces("Lyon", "fr");
    const assertion = expect(p).rejects.toBeInstanceOf(PlacesUnavailableError);
    await vi.advanceTimersByTimeAsync(5001);
    await assertion;
  });

  it("follows the label fallback order, drops unlabeled and duplicate results", async () => {
    fetchMock.mockImplementation(() =>
      ok([
        { lat: "1", lon: "2", name: "n", address: { city: "C", town: "T" } },
        { lat: "1", lon: "2", name: "n", address: { town: "T", village: "V" } },
        { lat: "1", lon: "2", name: "n", address: { village: "V", municipality: "M" } },
        { lat: "1", lon: "2", name: "n", address: { municipality: "M" } },
        { lat: "1", lon: "2", name: "Named", address: {} },
        { lat: "1", lon: "2", address: {} },
        { lat: "3", lon: "4", name: "Named", address: {} },
      ]),
    );
    const p = searchPlaces("x1", "fr");
    await vi.advanceTimersByTimeAsync(0);
    const places = await p;
    expect(places.map((x) => x.label)).toEqual(["C", "T", "V", "M", "Named"]);
    expect(places[0]).toEqual({ label: "C", lat: 1, lng: 2 });
  });

  it("serves a repeated search from the cache", async () => {
    const a = searchPlaces("Paris", "fr");
    await vi.advanceTimersByTimeAsync(0);
    await a;
    await searchPlaces("  PARIS ", "fr");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not cache failures", async () => {
    fetchMock.mockImplementationOnce(() => Promise.resolve(new Response("x", { status: 500 })));
    const a = searchPlaces("Nice", "fr");
    const assertion = expect(a).rejects.toBeInstanceOf(PlacesUnavailableError);
    await vi.advanceTimersByTimeAsync(0);
    await assertion;
    const b = searchPlaces("Nice", "fr");
    await vi.advanceTimersByTimeAsync(1000);
    await b;
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("reverse geocodes to the city result and caches by rounded coordinates", async () => {
    fetchMock.mockImplementation(() =>
      ok({ lat: "45.76", lon: "4.84", name: "x", address: { city: "Lyon" } }),
    );
    const a = reversePlace(45.7601, 4.8401, "fr");
    await vi.advanceTimersByTimeAsync(0);
    expect(await a).toEqual({ label: "Lyon", lat: 45.76, lng: 4.84 });
    expect(String(fetchMock.mock.calls[0][0])).toContain("/reverse?");
    expect(String(fetchMock.mock.calls[0][0])).toContain("zoom=10");
    await reversePlace(45.7602, 4.8402, "fr");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns null when reverse finds nothing", async () => {
    fetchMock.mockImplementation(() => ok({ error: "Unable to geocode" }));
    const a = reversePlace(0, 0, "fr");
    await vi.advanceTimersByTimeAsync(0);
    expect(await a).toBeNull();
  });

  it("shares one upstream call between concurrent identical searches", async () => {
    const a = searchPlaces("Lille", "fr");
    const b = searchPlaces("lille", "fr");
    await vi.advanceTimersByTimeAsync(2000);
    const [ra, rb] = await Promise.all([a, b]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(ra).toEqual(rb);
    expect(ra).not.toBe(rb);
  });

  it("returns copies of cached arrays", async () => {
    fetchMock.mockImplementation(() => ok([{ lat: "1", lon: "2", address: { city: "A" } }]));
    const a = searchPlaces("zz", "fr");
    await vi.advanceTimersByTimeAsync(0);
    (await a)[0].label = "mutated";
    expect((await searchPlaces("zz", "fr"))[0].label).toBe("A");
  });

  it("still waits 1000 ms after the start of a failed call", async () => {
    const starts: number[] = [];
    fetchMock.mockImplementation(() => {
      starts.push(performance.now());
      return starts.length === 1
        ? Promise.resolve(new Response("x", { status: 500 }))
        : ok([]);
    });
    const a = searchPlaces("fail", "fr");
    const failed = expect(a).rejects.toBeInstanceOf(PlacesUnavailableError);
    const b = searchPlaces("next", "fr");
    await vi.advanceTimersByTimeAsync(3000);
    await failed;
    await b;
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(1000);
  });

  it("returns the waiting count to 0 after the queue drains", async () => {
    const calls = Array.from({ length: 20 }, (_, i) => searchPlaces(`d${i}`, "fr"));
    expect(__waitingForTests()).toBe(20);
    await vi.advanceTimersByTimeAsync(25000);
    await Promise.all(calls);
    expect(__waitingForTests()).toBe(0);
    const again = searchPlaces("again", "fr");
    await vi.advanceTimersByTimeAsync(1000);
    await expect(again).resolves.toEqual([]);
  });
});
