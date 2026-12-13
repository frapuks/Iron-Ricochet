import { getAppUrl } from "@/lib/app-url";

export type Place = { label: string; lat: number; lng: number };
type PlaceLocale = "fr" | "en";

const DEFAULT_BASE = "https://nominatim.openstreetmap.org";
const MIN_INTERVAL_MS = 1000;
const MAX_WAITING = 20;
const TIMEOUT_MS = 5000;
const CACHE_SIZE = 500;
const MAX_LABEL = 120;

export class PlacesBusyError extends Error {
  constructor() {
    super("Too many place lookups waiting");
    this.name = "PlacesBusyError";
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
  inflight: Map<string, Promise<unknown>>;
};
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

/** One process-wide queue: upstream requests start at least 1 s apart. */
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const st = state();
  if (st.waiting >= MAX_WAITING) return Promise.reject(new PlacesBusyError());
  st.waiting++;
  const run = st.chain.then(async () => {
    const wait = st.lastStart + MIN_INTERVAL_MS - performance.now();
    if (wait > 0) await sleep(wait);
    st.lastStart = performance.now();
    st.waiting--;
    return task();
  });
  st.chain = run.catch(() => undefined);
  return run;
}

/** Cache hit, or share an identical in-flight lookup, or run it through the queue. */
async function cached<T>(key: string, load: () => Promise<T>, copy: (v: T) => T): Promise<T> {
  const st = state();
  if (st.cache.has(key)) return copy(st.cache.get(key) as T);
  let pending = st.inflight.get(key) as Promise<T> | undefined;
  if (!pending) {
    pending = load()
      .then((v) => remember(key, v))
      .finally(() => st.inflight.delete(key));
    st.inflight.set(key, pending);
  }
  return copy(await pending);
}

async function fetchJson(path: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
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

export function searchPlaces(query: string, locale: PlaceLocale): Promise<Place[]> {
  const key = `search:${locale}:${query.trim().toLowerCase()}`;
  return cached(
    key,
    async () => {
      const params = new URLSearchParams({
        format: "jsonv2",
        addressdetails: "1",
        limit: "5",
        featureType: "settlement",
        "accept-language": locale,
        q: query.trim(),
      });
      const data = await enqueue(() => fetchJson(`/search?${params}`));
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
  );
}

export function reversePlace(lat: number, lng: number, locale: PlaceLocale): Promise<Place | null> {
  const key = `reverse:${locale}:${lat.toFixed(3)},${lng.toFixed(3)}`;
  return cached<Place | null>(
    key,
    async () => {
      const params = new URLSearchParams({
        format: "jsonv2",
        addressdetails: "1",
        zoom: "10",
        lat: String(lat),
        lon: String(lng),
        "accept-language": locale,
      });
      const data = (await enqueue(() => fetchJson(`/reverse?${params}`))) as Raw & { error?: string };
      if (!data || typeof data !== "object") throw new PlacesUnavailableError("Unexpected upstream response");
      return data.error ? null : toPlace(data);
    },
    (p) => (p ? { ...p } : null),
  );
}
