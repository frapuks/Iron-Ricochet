import { cookies } from "next/headers";
import {
  HOLDER_COOKIE,
  HOLDER_COOKIE_MAX_AGE,
  generateBrowserKey,
  hashBrowserKey,
  isValidBrowserKey,
} from "@/lib/holder-key";
import { shouldUseSecureCookie } from "@/lib/device-cookie";
import { db } from "@/lib/db";
import { listAttachableHolders } from "./accounts";

/** Hash of this browser's holder key, or null when the cookie is missing or malformed. Read-only. */
export async function getBrowserKeyHash(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(HOLDER_COOKIE)?.value;
  return isValidBrowserKey(value) ? hashBrowserKey(value) : null;
}

/**
 * Reuses a valid holder cookie or creates one, (re)sets it to refresh its lifetime, and
 * returns the key hash. Setting a cookie is only allowed in server actions and route
 * handlers, never while rendering a page.
 */
export async function issueBrowserKey(): Promise<string> {
  const store = await cookies();
  const existing = store.get(HOLDER_COOKIE)?.value;
  const key = isValidBrowserKey(existing) ? existing : generateBrowserKey();
  store.set(HOLDER_COOKIE, key, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: HOLDER_COOKIE_MAX_AGE,
    secure: shouldUseSecureCookie(process.env),
  });
  return hashBrowserKey(key);
}

/**
 * At logout, forgets this browser as a holder, so a shared device stops showing the account's
 * tokens. The account's holders lose their link to this browser (the account still reaches them).
 * The cookie itself stays when it still holds passages that no account has taken: it is their only
 * link, and deleting it would lose them for good.
 */
export async function forgetBrowserKeyAtLogout(userId: string | null): Promise<"forgotten" | "kept"> {
  const keyHash = await getBrowserKeyHash();
  if (keyHash && userId) {
    await db.holder.updateMany({ where: { userId, browserToken: keyHash }, data: { browserToken: null } });
  }
  if (keyHash && (await listAttachableHolders(keyHash)).length > 0) return "kept";
  (await cookies()).delete(HOLDER_COOKIE);
  return "forgotten";
}
