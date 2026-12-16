"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deleteAccountSchema, type DeleteAccountInput } from "@/lib/auth-input";
import { feedbackInputSchema } from "@/lib/feedback-input";
import { claimInputSchema } from "@/lib/story-input";
import { isBusyError } from "@/server/busy-error";
import { deleteAccountWithPassword } from "@/server/account-deletion";
import { sendVerificationEmail } from "@/server/accounts";
import { endSession, getCurrentUser } from "@/server/current-user";
import { forgetBrowserKeyAtLogout } from "@/server/holder-session";
import { sendFeedback } from "@/server/feedback";
import { describeMailError } from "@/server/mailer";
import { setAlertsEnabled, updatePseudonym } from "@/server/profile";
import { removePushDevice } from "@/server/push-devices";

/**
 * `endpoint` is this browser's push subscription: a shared device must stop receiving the account's alerts.
 * Without JavaScript the form posts its FormData instead, and no push device is removed.
 * Either way, this browser stops being recognised as the account's holder.
 */
export async function logoutAction(endpoint?: unknown): Promise<void> {
  let userId: string | null = null;
  try {
    userId = (await getCurrentUser())?.id ?? null;
  } catch (e) {
    // Logging out must never fail because the account cannot be read: the session still ends.
    console.error("[logout] current user not read:", e instanceof Error ? e.message : e);
  }
  if (userId && typeof endpoint === "string" && endpoint.length > 0 && endpoint.length <= 2048) {
    try {
      await removePushDevice(userId, endpoint);
    } catch (e) {
      // Logging out must never fail because of a push device.
      console.error("[logout] push device not removed:", e instanceof Error ? e.message : e);
    }
  }
  await endSession();
  try {
    await forgetBrowserKeyAtLogout(userId);
  } catch (e) {
    // Logging out must never fail because of the holder cookie.
    console.error("[logout] holder cookie not checked:", e instanceof Error ? e.message : e);
  }
  redirect("/");
}

export async function updatePseudonymAction(
  pseudonym: string,
): Promise<{ ok: true } | { error: "invalid" | "samePseudonym" }> {
  const parsed = claimInputSchema.shape.pseudonym.safeParse(pseudonym);
  if (!parsed.success) return { error: "invalid" };
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount");
  const result = await updatePseudonym(user.id, parsed.data);
  if (!result.ok) return { error: result.reason };
  revalidatePath("/account");
  return { ok: true };
}

export async function setAlertsEnabledAction(enabled: unknown): Promise<{ ok: true } | { error: "invalid" }> {
  if (typeof enabled !== "boolean") return { error: "invalid" };
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount");
  await setAlertsEnabled(user.id, enabled);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function resendVerificationAction(): Promise<{ sent: true }> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount");
  try {
    await sendVerificationEmail(user.id);
  } catch (e) {
    console.error("Could not resend the verification email:", describeMailError(e));
  }
  return { sent: true };
}

export async function sendFeedbackAction(
  input: unknown,
): Promise<{ ok: true } | { error: "invalid" | "unavailable" | "unverified" | "throttled" | "failed" }> {
  const parsed = feedbackInputSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount");
  const result = await sendFeedback(user, parsed.data.kind, parsed.data.message);
  return result.ok ? { ok: true } : { error: result.reason };
}

export async function deleteAccountAction(input: DeleteAccountInput): Promise<{ error: "invalid" | "wrongPassword" | "throttled" | "admin" | "busy" }> {
  const parsed = deleteAccountSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount");
  let result;
  try {
    result = await deleteAccountWithPassword(user.id, parsed.data.currentPassword, parsed.data.mode);
  } catch (e) {
    // The account is busy (a lock or a timeout): nothing was deleted, so the user can simply try again.
    if (isBusyError(e)) return { error: "busy" };
    throw e;
  }
  if (!result.ok) return { error: result.reason };
  await endSession();
  redirect("/");
}
