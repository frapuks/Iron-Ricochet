"use server";

import { getLocale } from "next-intl/server";
import { thanksSignupInputSchema, type ThanksSignupInput } from "@/lib/auth-input";
import { getDeviceId } from "@/lib/device";
import { normalizeTokenCode } from "@/lib/token-code";
import { attachHolder, findBrowserCurrentHolder, signUp } from "@/server/accounts";
import { getCurrentUser, startSession } from "@/server/current-user";
import { getBrowserKeyHash } from "@/server/holder-session";
import { postAuthRedirect } from "@/server/post-auth";
import { findTokenId } from "@/server/token-view";

export type ThanksSignupError = "invalid" | "notHolder" | "emailTaken" | "throttled";

/** Creates an account from the confirmation screen and attaches the holder just created. */
export async function thanksSignupAction(
  code: string,
  input: ThanksSignupInput,
): Promise<{ error: ThanksSignupError }> {
  if (typeof code !== "string") return { error: "invalid" };
  const parsed = thanksSignupInputSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };

  const canonical = normalizeTokenCode(code);
  const keyHash = await getBrowserKeyHash();
  const tokenId = canonical ? await findTokenId(canonical) : null;
  if (!tokenId || !keyHash || (await getCurrentUser())) return { error: "notHolder" };
  const holder = await findBrowserCurrentHolder(tokenId, keyHash);
  if (!holder) return { error: "notHolder" };

  const locale = (await getLocale()) === "en" ? "en" : "fr";
  const result = await signUp(
    { pseudonym: holder.pseudonym, email: parsed.data.email, password: parsed.data.password, ageConfirmed: true, termsAccepted: true },
    { deviceId: (await getDeviceId()) ?? "anonymous", locale, pseudonymMasked: holder.pseudonymMasked },
  );
  if (!result.ok) return { error: result.reason };
  await startSession(result.userId);
  await attachHolder(result.userId, holder.id, keyHash);
  // redirect() throws: it is called outside any try/catch.
  return postAuthRedirect("/tokens");
}
