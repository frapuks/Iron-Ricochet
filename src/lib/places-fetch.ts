export const PLACES_TIMEOUT_MS = 8000;

/**
 * GET JSON from our places routes with a client-side timeout. `staleSignal` is the caller's
 * own abort (a newer request replaced this one). A timeout rejects like any other failure,
 * so the caller shows the "not responding" message; check `staleSignal.aborted` to tell a
 * stale abort (stay silent) from a real failure.
 *
 * The signals are combined by hand (no AbortSignal.any / AbortSignal.timeout): those are
 * missing on older Safari (before 17.4) and would make every lookup fail there.
 */
export async function fetchPlaces<T>(url: string, staleSignal: AbortSignal, timeoutMs = PLACES_TIMEOUT_MS): Promise<T> {
  const internal = new AbortController();
  const abort = () => internal.abort();
  if (staleSignal.aborted) abort();
  else staleSignal.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, timeoutMs);
  try {
    const res = await fetch(url, { signal: internal.signal });
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
    staleSignal.removeEventListener("abort", abort);
  }
}
