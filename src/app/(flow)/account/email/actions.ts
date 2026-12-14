"use server";

import { redirect } from "next/navigation";
import { changeEmailSchema, type ChangeEmailInput } from "@/lib/auth-input";
import { getCurrentUser } from "@/server/current-user";
import { requestEmailChange } from "@/server/profile";

export type ChangeEmailError = "invalid" | "wrongPassword" | "throttled" | "sameEmail";

export async function changeEmailAction(input: ChangeEmailInput): Promise<{ sent: string } | { error: ChangeEmailError }> {
  const parsed = changeEmailSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount%2Femail");
  const result = await requestEmailChange(user.id, parsed.data.newEmail, parsed.data.currentPassword);
  if (!result.ok) return { error: result.reason };
  return { sent: parsed.data.newEmail };
}
