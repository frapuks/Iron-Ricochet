"use server";

import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { claimInputSchema, type ClaimInput } from "@/lib/story-input";
import { isBusyError } from "@/server/busy-error";
import { claimToken } from "@/server/claim";
import { getCurrentUser } from "@/server/current-user";
import { issueBrowserKey } from "@/server/holder-session";
import { notifyInBackground, planNewPassage } from "@/server/notification-fanout";

export type ClaimActionError =
  | "invalid"
  | "busy"
  | "notFound"
  | "currentHolder"
  | "dateInFuture"
  | "dateBeforePrevious"
  | "tooMany"
  | "ageRequired";

export async function claimAction(
  code: string,
  input: ClaimInput,
  options?: { wantsAccount?: boolean },
): Promise<{ error: ClaimActionError }> {
  // Server actions take any client payload: a non-string code is refused, not a crash.
  if (typeof code !== "string") return { error: "invalid" };
  const parsed = claimInputSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };

  const user = await getCurrentUser();
  const keyHash = await issueBrowserKey();
  const locale = (await getLocale()) === "en" ? "en" : "fr";

  let result;
  try {
    result = await claimToken(code, parsed.data, { keyHash, userId: user?.id ?? null }, locale);
  } catch (e) {
    if (isBusyError(e)) return { error: "busy" };
    throw e;
  }
  // redirect() throws a special error: it is called outside the try/catch.
  // The canonical code from the database, never the client's own string.
  if (result.ok) {
    // After the commit, outside the token lock: the alerts never slow down or fail the claim.
    const { passageId } = result;
    notifyInBackground(() => planNewPassage(passageId));
    const account = options?.wantsAccount === true && !user;
    redirect(`/j/${result.code}/thanks${account ? "?account=1" : ""}`);
  }
  return { error: result.reason };
}
