import { getAppUrl } from "@/lib/app-url";

export type Place = { label: string; lat: number; lng: number };
type PlaceLocale = "fr" | "en";

const DEFAULT_BASE = "https://nominatim.openstreetmap.org";
const MIN_INTERVAL_MS = 1000;
// Requests start 1 s apart: past 4 waiting, the wait would exceed the client's patience.
const MAX_WAITING = 4;
const TIMEOUT_MS = 5000;
const CACHE_SIZE = 500;
const MAX_LABEL = 120;
/** Decimals kept on a position sent to Nominatim (about 100 m). */
export const REVERSE_DECIMALS = 3;

export class PlacesBusyError extends Error {
  constructor() {
    super("Too many place lookups waiting");
    this.name = "PlacesBusyError";
  }
}

/** The caller's request was aborted (the browser gave up): nothing was or will be fetched for it. */
export class PlacesAbortedError extends Error {
  constructor() {
    super("Place lookup aborted by the caller");
    this.name = "PlacesAbortedError";
  }
}

export class PlacesUnavailableError extends Error {
  constructor(message = "Place lookup unavailable") {
    super(message);
    this.name = "PlacesUnavailableError";
  }
}

// State lives on globalThis so every route bundle in the process shares one throttle.
type PlacesState = {
  chain: Promise<unknown>;
  waiting: number;
  lastStart: number;
  cache: Map<string, unknown>;
  inflight: Map<string, Inflight>;
};
/** A lookup shared by identical concurrent requests; cancelled only when all its waiters abort. */
type Inflight = { promise: Promise<unknown>; controller: AbortController; waiters: number };
const STATE_KEY = Symbol.for("ricochet.places.state");
const g = globalThis as unknown as Record<symbol, PlacesState | undefined>;

function freshState(): PlacesState {
  return {
    chain: Promise.resolve(),
    waiting: 0,
    lastStart: Number.NEGATIVE_INFINITY,
    cache: new Map(),
    inflight: new Map(),
  };
}
function state(): PlacesState {
  return (g[STATE_KEY] ??= freshState());
}

export function __resetPlacesForTests() {
  g[STATE_KEY] = freshState();
}

export function __waitingForTests(): number {
  return state().waiting;
}

function baseUrl(): string {
  const configured = process.env.NOMINATIM_URL?.trim();
  return (configured || DEFAULT_BASE).replace(/\/+$/, "");
}

function userAgent(): string {
  try {
    return `Ricochet (+${getAppUrl()})`;
  } catch {
    return "Ricochet";
  }
}

function remember<T>(key: string, value: T): T {
  const { cache } = state();
  cache.delete(key);
  cache.set(key, value);
  if (cache.size > CACHE_SIZE) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  return value;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * One process-wide queue: upstream requests start at least 1 s apart. A task whose
 * signal aborts leaves the queue at once; when its turn comes it is skipped without
 * calling upstream and without using a 1 s slot.
 */
function enqueue<T>(task: () => Promise<T>, signal: AbortSignal): Promise<T> {
  const st = state();
  if (signal.aborted) return Promise.reject(new PlacesAbortedError());
  if (st.waiting >= MAX_WAITING) return Promise.reject(new PlacesBusyError());
  st.waiting++;
  let waiting = true;
  const leave = () => {
    if (waiting) {
      waiting = false;
      st.waiting--;
    }
  };
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      leave();
      reject(new PlacesAbortedError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
    const run = st.chain.then(async () => {
      if (signal.aborted) return;
      const wait = st.lastStart + MIN_INTERVAL_MS - performance.now();
      if (wait > 0) await sleep(wait);
      if (signal.aborted) return;
      signal.removeEventListener("abort", onAbort);
      st.lastStart = performance.now();
      leave();
      try {
        resolve(await task());
      } catch (error) {
        reject(error);
      }
    });
    st.chain = run.catch(() => undefined);
  });
}

/**
 * Cache hit, or share an identical in-flight lookup, or run it through the queue.
 * `signal` is the caller's request: when it aborts, this caller gets PlacesAbortedError
 * at once, and the shared lookup is cancelled only if no other caller still waits for it.
 */
function cached<T>(
  key: string,
  load: (signal: AbortSignal) => Promise<T>,
  copy: (v: T) => T,
  signal: AbortSignal = new AbortController().signal,
): Promise<T> {
  const st = state();
  if (st.cache.has(key)) return Promise.resolve(copy(st.cache.get(key) as T));
  if (signal.aborted) return Promise.reject(new PlacesAbortedError());
  let entry = st.inflight.get(key);
  if (!entry) {
    const controller = new AbortController();
    const created: Inflight = { promise: Promise.resolve(), controller, waiters: 0 };
    created.promise = load(controller.signal)
      .then((v) => remember(key, v))
      .finally(() => {
        if (st.inflight.get(key) === created) st.inflight.delete(key);
      });
    st.inflight.set(key, created);
    entry = created;
  }
  const shared = entry;
  shared.waiters++;
  return new Promise<T>((resolve, reject) => {
    let done = false;
    const finish = () => {
      done = true;
      shared.waiters--;
      signal.removeEventListener("abort", onAbort);
    };
    const onAbort = () => {
      if (done) return;
      finish();
      if (shared.waiters === 0) {
        if (st.inflight.get(key) === shared) st.inflight.delete(key);
        shared.controller.abort();
      }
      reject(new PlacesAbortedError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
    shared.promise.then(
      (v) => {
        if (done) return;
        finish();
        resolve(copy(v as T));
      },
      (error: unknown) => {
        if (done) return;
        finish();
        reject(error);
      },
    );
  });
}

async function fetchJson(path: string, signal: AbortSignal): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  try {
    const response = await fetch(`${baseUrl()}${path}`, {
      headers: { "User-Agent": userAgent(), Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) throw new PlacesUnavailableError(`Upstream status ${response.status}`);
    return await response.json();
  } catch (error) {
    if (error instanceof PlacesUnavailableError) throw error;
    throw new PlacesUnavailableError();
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}

type Raw = {
  lat?: string;
  lon?: string;
  name?: string;
  address?: Record<string, string | undefined>;
};

function toPlace(raw: Raw): Place | null {
  const a = raw.address ?? {};
  const label = (a.city ?? a.town ?? a.village ?? a.municipality ?? raw.name ?? "")
    .trim()
    .slice(0, MAX_LABEL)
    .trim();
  const lat = Number(raw.lat);
  const lng = Number(raw.lon);
  if (!label || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { label, lat, lng };
}

export function searchPlaces(query: string, locale: PlaceLocale, signal?: AbortSignal): Promise<Place[]> {
  const key = `search:${locale}:${query.trim().toLowerCase()}`;
  return cached(
    key,
    async (shared) => {
      const params = new URLSearchParams({
        format: "jsonv2",
        addressdetails: "1",
        limit: "5",
        featureType: "settlement",
        "accept-language": locale,
        q: query.trim(),
      });
      const data = await enqueue(() => fetchJson(`/search?${params}`, shared), shared);
      if (!Array.isArray(data)) throw new PlacesUnavailableError("Unexpected upstream response");
      const seen = new Set<string>();
      const places: Place[] = [];
      for (const raw of data as Raw[]) {
        const place = toPlace(raw);
        if (!place || seen.has(place.label)) continue;
        seen.add(place.label);
        places.push(place);
      }
      return places;
    },
    (places) => places.map((p) => ({ ...p })),
    signal,
  );
}

export function reversePlace(lat: number, lng: number, locale: PlaceLocale, signal?: AbortSignal): Promise<Place | null> {
  // Rounded to about 100 m: the same precision for the cache key and for what leaves the server.
  const rlat = lat.toFixed(REVERSE_DECIMALS);
  const rlng = lng.toFixed(REVERSE_DECIMALS);
  const key = `reverse:${locale}:${rlat},${rlng}`;
  return cached<Place | null>(
    key,
    async (shared) => {
      const params = new URLSearchParams({
        format: "jsonv2",
        addressdetails: "1",
        zoom: "10",
        lat: rlat,
        lon: rlng,
        "accept-language": locale,
      });
      const data = (await enqueue(() => fetchJson(`/reverse?${params}`, shared), shared)) as Raw & { error?: string };
      if (!data || typeof data !== "object") throw new PlacesUnavailableError("Unexpected upstream response");
      return data.error ? null : toPlace(data);
    },
    (p) => (p ? { ...p } : null),
    signal,
  );
}
