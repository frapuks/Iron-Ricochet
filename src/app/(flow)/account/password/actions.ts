"use server";

import { redirect } from "next/navigation";
import { changePasswordSchema, type ChangePasswordInput } from "@/lib/auth-input";
import { getCurrentUser } from "@/server/current-user";
import { changePassword } from "@/server/profile";

export async function changePasswordAction(input: ChangePasswordInput): Promise<{ error: "invalid" | "wrongPassword" | "throttled" }> {
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount%2Fpassword");
  const result = await changePassword(user.id, user.sessionId, parsed.data.currentPassword, parsed.data.newPassword);
  if (!result.ok) return { error: result.reason };
  redirect("/account?saved=password");
}
