export const PLACES_TIMEOUT_MS = 8000;

/**
 * GET JSON from our places routes with a client-side timeout. `staleSignal` is the caller's
 * own abort (a newer request replaced this one). A timeout rejects like any other failure,
 * so the caller shows the "not responding" message; check `staleSignal.aborted` to tell a
 * stale abort (stay silent) from a real failure.
 */
export async function fetchPlaces<T>(url: string, staleSignal: AbortSignal, timeoutMs = PLACES_TIMEOUT_MS): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.any([staleSignal, AbortSignal.timeout(timeoutMs)]) });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as T;
}
