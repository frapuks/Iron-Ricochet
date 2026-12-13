// Pure helpers (no `next/headers` import): usable from the proxy, server code and tests.

export const HOLDER_COOKIE = "ricochet_holder";
export const HOLDER_COOKIE_MAX_AGE = 400 * 24 * 3600; // 400 days, the browser cap

const KEY_RE = /^[A-Za-z0-9_-]{43}$/;

/** 32 random bytes, base64url without padding (43 characters). */
export function generateBrowserKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function isValidBrowserKey(v: unknown): v is string {
  return typeof v === "string" && KEY_RE.test(v);
}

/** SHA-256 hex. Only this hash is ever stored; the raw key stays in the cookie. */
export async function hashBrowserKey(key: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
