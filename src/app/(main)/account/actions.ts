"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { claimInputSchema } from "@/lib/story-input";
import { sendVerificationEmail } from "@/server/accounts";
import { endSession, getCurrentUser } from "@/server/current-user";
import { updatePseudonym } from "@/server/profile";

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect("/");
}

export async function updatePseudonymAction(pseudonym: string): Promise<{ ok: true } | { error: "invalid" }> {
  const parsed = claimInputSchema.shape.pseudonym.safeParse(pseudonym);
  if (!parsed.success) return { error: "invalid" };
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount");
  await updatePseudonym(user.id, parsed.data);
  revalidatePath("/account");
  return { ok: true };
}

export async function resendVerificationAction(): Promise<{ sent: true }> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount");
  try {
    await sendVerificationEmail(user.id);
  } catch (e) {
    console.error("Could not resend the verification email", e);
  }
  return { sent: true };
}
