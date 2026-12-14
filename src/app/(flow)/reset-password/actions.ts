"use server";

import { cookies } from "next/headers";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, isLocale } from "@/i18n/config";
import { passwordSchema } from "@/lib/auth-input";
import { resetPassword } from "@/server/accounts";
import { startSession } from "@/server/current-user";
import { postAuthRedirect } from "@/server/post-auth";

export async function resetAction(token: string, password: string): Promise<{ error: "invalid" | "expired" }> {
  if (typeof token !== "string" || !passwordSchema.safeParse(password).success) return { error: "invalid" };
  const result = await resetPassword(token, password);
  if (!result.ok) {
    // A used, expired or unknown link all read as "expired" to the user.
    return { error: "expired" };
  }
  await startSession(result.userId);
  // Same steps as a login: the account's language wins (R15), then the attach offer.
  if (isLocale(result.locale)) {
    (await cookies()).set(LOCALE_COOKIE, result.locale, { maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: "lax", path: "/" });
  }
  // redirect() throws: it is called outside any try/catch.
  return postAuthRedirect("/tokens");
}
