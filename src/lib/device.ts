import { cookies } from "next/headers";
import { DEVICE_COOKIE, isValidDeviceId } from "./device-cookie";

export { DEVICE_COOKIE };

/**
 * Anonymous per-browser identifier set by `src/proxy.ts`. Null when missing or
 * malformed: callers must then use the shared bucket "anonymous" for rate limiting.
 */
export async function getDeviceId(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(DEVICE_COOKIE)?.value;
  return isValidDeviceId(value) ? value : null;
}
