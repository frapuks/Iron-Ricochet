"use server";

import { redirect } from "next/navigation";
import { passwordSchema } from "@/lib/auth-input";
import { resetPassword } from "@/server/accounts";
import { startSession } from "@/server/current-user";

export async function resetAction(token: string, password: string): Promise<{ error: "invalid" | "expired" }> {
  if (typeof token !== "string" || !passwordSchema.safeParse(password).success) return { error: "invalid" };
  const result = await resetPassword(token, password);
  if (!result.ok) {
    // A used, expired or unknown link all read as "expired" to the user.
    return { error: "expired" };
  }
  await startSession(result.userId);
  redirect("/tokens");
}
