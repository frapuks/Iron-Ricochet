import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchPlaces } from "./places-fetch";

afterEach(() => vi.unstubAllGlobals());

const hangingFetch = (_url: string, init: { signal: AbortSignal }) =>
  new Promise((_resolve, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason)));

describe("fetchPlaces", () => {
  it("rejects on timeout while the caller's signal stays un-aborted", async () => {
    vi.stubGlobal("fetch", hangingFetch);
    const stale = new AbortController();
    await expect(fetchPlaces("/x", stale.signal, 20)).rejects.toBeDefined();
    expect(stale.signal.aborted).toBe(false);
  });

  it("rejects on a stale abort with the caller's signal aborted", async () => {
    vi.stubGlobal("fetch", hangingFetch);
    const stale = new AbortController();
    const p = fetchPlaces("/x", stale.signal, 5000);
    stale.abort();
    await expect(p).rejects.toBeDefined();
    expect(stale.signal.aborted).toBe(true);
  });

  it("rejects on a non-ok status", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 503 }));
    await expect(fetchPlaces("/x", new AbortController().signal)).rejects.toThrow("503");
  });
});
