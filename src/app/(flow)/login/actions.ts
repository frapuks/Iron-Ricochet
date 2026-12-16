"use server";

import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, isLocale } from "@/i18n/config";
import { pseudonymFromEmail } from "@/lib/pseudonym-from-email";
import { loginInputSchema, signupInputSchema, type LoginInput, type SignupInput } from "@/lib/auth-input";
import { getDeviceId } from "@/lib/device";
import { logIn, signUp } from "@/server/accounts";
import { startSession } from "@/server/current-user";
import { postAuthRedirect } from "@/server/post-auth";

export type LoginActionError = "invalid" | "throttled";
export type SignupActionError = "invalid" | "emailTaken" | "throttled";

export async function loginAction(input: LoginInput, next: string): Promise<{ error: LoginActionError }> {
  const parsed = loginInputSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };
  const result = await logIn(parsed.data, { deviceId: (await getDeviceId()) ?? "anonymous" });
  if (!result.ok) return { error: result.reason };
  await startSession(result.userId);
  // The account's language wins over the browser's (R15).
  if (isLocale(result.locale)) {
    (await cookies()).set(LOCALE_COOKIE, result.locale, { maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: "lax", path: "/" });
  }
  // redirect() throws: it is called outside any try/catch.
  return postAuthRedirect(next);
}

export async function signupAction(input: SignupInput, next: string): Promise<{ error: SignupActionError }> {
  const parsed = signupInputSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };
  const locale = (await getLocale()) === "en" ? "en" : "fr";
  const pseudonym = pseudonymFromEmail(parsed.data.email);
  const result = await signUp({ ...parsed.data, pseudonym }, { deviceId: (await getDeviceId()) ?? "anonymous", locale });
  if (!result.ok) return { error: result.reason };
  await startSession(result.userId);
  return postAuthRedirect(next);
}
