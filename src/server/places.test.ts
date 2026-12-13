import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PlacesAbortedError,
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

  it("throws busy as soon as the expected wait would exceed about 4 s", async () => {
    const calls = Array.from({ length: 4 }, (_, i) => searchPlaces(`q${i}`, "fr"));
    await expect(searchPlaces("overflow", "fr")).rejects.toBeInstanceOf(PlacesBusyError);
    await vi.advanceTimersByTimeAsync(5000);
    await Promise.all(calls);
  });

  it("skips a queued lookup whose request was aborted, without using a 1 s slot", async () => {
    const starts: { url: string; at: number }[] = [];
    fetchMock.mockImplementation((url: string) => {
      starts.push({ url, at: Date.now() });
      return ok([]);
    });
    const first = searchPlaces("first", "fr");
    const controller = new AbortController();
    const aborted = searchPlaces("gone", "fr", controller.signal);
    const abortedAssertion = expect(aborted).rejects.toBeInstanceOf(PlacesAbortedError);
    const third = searchPlaces("third", "fr");
    controller.abort();
    await abortedAssertion;
    await vi.advanceTimersByTimeAsync(3000);
    await Promise.all([first, third]);
    expect(starts.map((s) => new URL(s.url).searchParams.get("q"))).toEqual(["first", "third"]);
    expect(starts[1].at - starts[0].at).toBe(1000);
    expect(__waitingForTests()).toBe(0);
  });

  it("rejects at once when the request is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(searchPlaces("late", "fr", controller.signal)).rejects.toBeInstanceOf(PlacesAbortedError);
    await vi.advanceTimersByTimeAsync(2000);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("still serves a shared lookup when one of its waiters aborts", async () => {
    fetchMock.mockImplementation((url: string) =>
      ok(new URL(url).searchParams.get("q") === "Lille" ? [{ lat: "50.6", lon: "3.06", address: { city: "Lille" } }] : []),
    );
    const blocker = searchPlaces("first", "fr");
    const controller = new AbortController();
    const a = searchPlaces("Lille", "fr", controller.signal);
    const aAssertion = expect(a).rejects.toBeInstanceOf(PlacesAbortedError);
    const b = searchPlaces("lille", "fr", new AbortController().signal);
    controller.abort();
    await aAssertion;
    await vi.advanceTimersByTimeAsync(3000);
    await blocker;
    expect(await b).toEqual([{ label: "Lille", lat: 50.6, lng: 3.06 }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("cancels a shared lookup once all its waiters abort", async () => {
    const blocker = searchPlaces("first", "fr");
    const c1 = new AbortController();
    const c2 = new AbortController();
    const a = searchPlaces("Lens", "fr", c1.signal);
    const b = searchPlaces("lens", "fr", c2.signal);
    const assertions = [a, b].map((p) => expect(p).rejects.toBeInstanceOf(PlacesAbortedError));
    c1.abort();
    c2.abort();
    await Promise.all(assertions);
    await vi.advanceTimersByTimeAsync(3000);
    await blocker;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // A later identical lookup starts afresh.
    const again = searchPlaces("Lens", "fr");
    await vi.advanceTimersByTimeAsync(1000);
    await again;
    expect(fetchMock).toHaveBeenCalledTimes(2);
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
    const sent = new URL(String(fetchMock.mock.calls[0][0])).searchParams;
    expect(sent.get("lat")).toBe("45.760");
    expect(sent.get("lon")).toBe("4.840");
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

  it("never sends exponent notation for tiny coordinates", async () => {
    fetchMock.mockImplementation(() => ok({ error: "Unable to geocode" }));
    const a = reversePlace(0.0000001, -0.0000001, "fr");
    await vi.advanceTimersByTimeAsync(0);
    await a;
    const sent = new URL(String(fetchMock.mock.calls[0][0])).searchParams;
    expect(sent.get("lat")).toBe("0.000");
    expect(sent.get("lon")).toBe("-0.000");
  });

  it("returns the waiting count to 0 after the queue drains", async () => {
    const calls = Array.from({ length: 4 }, (_, i) => searchPlaces(`d${i}`, "fr"));
    expect(__waitingForTests()).toBe(4);
    await vi.advanceTimersByTimeAsync(5000);
    await Promise.all(calls);
    expect(__waitingForTests()).toBe(0);
    const again = searchPlaces("again", "fr");
    await vi.advanceTimersByTimeAsync(1000);
    await expect(again).resolves.toEqual([]);
  });
});
