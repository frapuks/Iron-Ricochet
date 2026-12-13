import { cookies } from "next/headers";

export const DEVICE_COOKIE = "ricochet_device";

/** Anonymous per-browser identifier set by `src/proxy.ts`. */
export async function getDeviceId(): Promise<string | null> {
  const store = await cookies();
  return store.get(DEVICE_COOKIE)?.value ?? null;
}
