import { generateBrowserKey, hashBrowserKey, isValidBrowserKey } from "./holder-key";

// Pure helpers (no `next/headers` import): usable from the proxy, server code and tests.

export const SESSION_COOKIE = "ricochet_session";
export const SESSION_MAX_AGE = 90 * 24 * 3600;

export const generateSessionToken = generateBrowserKey;
export const isValidSessionToken = isValidBrowserKey;
export const hashSessionToken = hashBrowserKey;

/** The proxy slides the cookie expiry on page loads only, and only for a well-formed value. */
export function shouldRefreshSessionCookie(method: string, value: string | undefined): boolean {
  return method === "GET" && isValidSessionToken(value);
}
