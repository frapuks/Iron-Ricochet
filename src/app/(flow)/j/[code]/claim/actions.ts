"use server";

import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { claimInputSchema, type ClaimInput } from "@/lib/story-input";
import { isBusyError } from "@/server/busy-error";
import { claimToken } from "@/server/claim";
import { issueBrowserKey } from "@/server/holder-session";

export type ClaimActionError =
  | "invalid"
  | "busy"
  | "notFound"
  | "currentHolder"
  | "dateInFuture"
  | "dateBeforePrevious";

export async function claimAction(code: string, input: ClaimInput): Promise<{ error: ClaimActionError }> {
  const parsed = claimInputSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };

  const keyHash = await issueBrowserKey();
  const locale = (await getLocale()) === "en" ? "en" : "fr";

  let result;
  try {
    result = await claimToken(code, parsed.data, keyHash, locale);
  } catch (e) {
    if (isBusyError(e)) return { error: "busy" };
    throw e;
  }
  // redirect() throws a special error: it is called outside the try/catch.
  if (result.ok) redirect(`/j/${code}/thanks`);
  return { error: result.reason };
}
