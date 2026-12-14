import { cookies } from "next/headers";
import { DEVICE_COOKIE, isValidDeviceId } from "./device-cookie";

export { DEVICE_COOKIE };

/**
 * Anonymous per-browser identifier set by `src/proxy.ts`. On the pages and actions the
 * proxy matches, it issues a cookie when the request has none, so a client that drops
 * cookies gets a fresh device on every request and is not throttled by the app (see
 * docs/deploiement.md for IP throttling at the reverse proxy). `/api/places/` is left
 * out of the matcher: there a cookie-less client gets null, and the places routes put
 * every such client in one shared bucket. Null whenever the cookie is missing or
 * malformed in the current request; the other callers fall back to "anonymous".
 */
export async function getDeviceId(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(DEVICE_COOKIE)?.value;
  return isValidDeviceId(value) ? value : null;
}
