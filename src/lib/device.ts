import { cookies } from "next/headers";
import { DEVICE_COOKIE, isValidDeviceId } from "./device-cookie";

export { DEVICE_COOKIE };

/**
 * Anonymous per-browser identifier set by `src/proxy.ts`. The proxy always issues a
 * cookie, so a client that drops cookies gets a fresh device on every request and is
 * not throttled by the app (see docs/deploiement.md for IP throttling at the reverse
 * proxy). Null only when the cookie is missing or malformed in the current request;
 * callers fall back to "anonymous" defensively.
 */
export async function getDeviceId(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(DEVICE_COOKIE)?.value;
  return isValidDeviceId(value) ? value : null;
}
