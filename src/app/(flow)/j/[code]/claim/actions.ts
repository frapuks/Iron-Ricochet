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
  // Server actions take any client payload: a non-string code is refused, not a crash.
  if (typeof code !== "string") return { error: "invalid" };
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
  // The canonical code from the database, never the client's own string.
  if (result.ok) redirect(`/j/${result.code}/thanks`);
  return { error: result.reason };
}
