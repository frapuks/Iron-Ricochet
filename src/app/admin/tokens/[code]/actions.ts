"use server";

import { isAdminUser } from "@/server/admin-guard";
import { getCurrentUser } from "@/server/current-user";
import { sendInBackground } from "@/server/mail-queue";
import { decideDirect } from "@/server/moderation";

const TARGET_TYPES: readonly string[] = ["STORY", "PASSAGE", "PSEUDONYM"];

export type DirectDecisionInput = {
  action: "HIDE" | "RESTORE";
  targetType: "STORY" | "PASSAGE" | "PSEUDONYM";
  targetId: string;
};

export type DirectDecisionResult =
  | { ok: true }
  | { error: "forbidden" | "invalid" | "notFound" | "notApplicable" | "busy" };

export async function directDecisionAction(input: DirectDecisionInput): Promise<DirectDecisionResult> {
  const user = await getCurrentUser();
  if (!isAdminUser(user) || !user) return { error: "forbidden" };

  if (
    typeof input !== "object" ||
    input === null ||
    (input.action !== "HIDE" && input.action !== "RESTORE") ||
    typeof input.targetType !== "string" ||
    !TARGET_TYPES.includes(input.targetType) ||
    typeof input.targetId !== "string" ||
    input.targetId.length === 0 ||
    input.targetId.length > 64
  ) {
    return { error: "invalid" };
  }

  let result;
  try {
    result = await decideDirect(
      { action: input.action, targetType: input.targetType, targetId: input.targetId },
      user.id,
    );
  } catch {
    // Lock contention (deadlock, transaction timeout): nothing was applied, the admin can retry.
    return { error: "busy" };
  }
  if (!result.ok) return { error: result.reason === "notFound" ? "notFound" : "notApplicable" };

  sendInBackground(result.mails);
  return { ok: true };
}
