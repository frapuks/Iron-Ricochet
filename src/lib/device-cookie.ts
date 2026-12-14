// Pure helpers shared by the proxy and server code (no `next/headers` import).

export const DEVICE_COOKIE = "ricochet_device";
export const DEVICE_COOKIE_MAX_AGE = 365 * 24 * 3600;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidDeviceId(value: string | undefined | null): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/**
 * The `Secure` flag must match how the site is really served: a Secure cookie is
 * dropped by browsers on plain HTTP. APP_URL decides; without it, fall back to NODE_ENV.
 */
export function shouldUseSecureCookie(env: {
  APP_URL?: string;
  NODE_ENV?: string;
}): boolean {
  if (env.APP_URL) return env.APP_URL.startsWith("https://");
  return env.NODE_ENV === "production";
}
