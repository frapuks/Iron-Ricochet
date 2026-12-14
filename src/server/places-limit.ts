export const PLACES_DEVICE_LIMIT = 30;
export const PLACES_WINDOW_MS = 60_000;
const MAX_KEYS = 10_000;

const g = globalThis as { __ricochetPlacesLimit?: Map<string, number[]> };
const buckets: Map<string, number[]> = (g.__ricochetPlacesLimit ??= new Map());

/** In-memory sliding window per device, shared by both places routes. Returns false when over the limit. */
export function takePlacesSlot(deviceId: string | null, now: number = Date.now()): boolean {
  const key = deviceId ?? "anonymous";
  const recent = (buckets.get(key) ?? []).filter((t) => t > now - PLACES_WINDOW_MS);
  // Re-insert so the Map's insertion order keeps the least recently used key first.
  buckets.delete(key);
  if (recent.length >= PLACES_DEVICE_LIMIT) {
    buckets.set(key, recent);
    return false;
  }
  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > MAX_KEYS) buckets.delete(buckets.keys().next().value!);
  return true;
}

export function __resetPlacesLimitForTests(): void {
  buckets.clear();
}
