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

let chain: Promise<unknown> = Promise.resolve();
let waiting = 0;
let lastStart = 0;
const cache = new Map<string, unknown>();

export function __resetPlacesForTests() {
  chain = Promise.resolve();
  waiting = 0;
  lastStart = 0;
  cache.clear();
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
  if (waiting >= MAX_WAITING) return Promise.reject(new PlacesBusyError());
  waiting++;
  const run = chain.then(async () => {
    const wait = lastStart + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastStart = Date.now();
    waiting--;
    return task();
  });
  chain = run.catch(() => undefined);
  return run;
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

export async function searchPlaces(query: string, locale: PlaceLocale): Promise<Place[]> {
  const key = `search:${locale}:${query.trim().toLowerCase()}`;
  const hit = cache.get(key) as Place[] | undefined;
  if (hit) return hit;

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
  return remember(key, places);
}

export async function reversePlace(
  lat: number,
  lng: number,
  locale: PlaceLocale,
): Promise<Place | null> {
  const key = `reverse:${locale}:${lat.toFixed(3)},${lng.toFixed(3)}`;
  if (cache.has(key)) return cache.get(key) as Place | null;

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
  const place = data.error ? null : toPlace(data);
  return remember(key, place);
}
