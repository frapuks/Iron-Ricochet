"use server";

import { emailSchema } from "@/lib/auth-input";
import { requestPasswordReset } from "@/server/accounts";
import { describeMailError } from "@/server/mailer";

export async function forgotAction(email: string): Promise<{ sent: true } | { error: "invalid" }> {
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) return { error: "invalid" };
  // Not awaited: the response time must not reveal whether the address has an account.
  void requestPasswordReset(parsed.data).catch((e) => console.error("Password reset failed:", describeMailError(e)));
  return { sent: true };
}
