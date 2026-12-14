"use server";

import { isAdminUser } from "@/server/admin-guard";
import { getCurrentUser } from "@/server/current-user";
import { sendInBackground } from "@/server/mail-queue";
import { decideReport } from "@/server/moderation";
import { listQueue, type DecisionAction } from "@/server/moderation-queue";

const ACTIONS: readonly string[] = ["REJECT", "HIDE", "DELETE", "MARK_DISPUTED", "REPLACE_PSEUDONYM", "DELETE_ACCOUNT"];
const COMMENT_MAX = 500;

export type DecideReportResult =
  | { ok: true; next: string | null }
  | { error: "forbidden" | "invalid" | "busy" | "notFound" | "alreadyHandled" | "notApplicable" | "admin" };

export async function decideReportAction(
  key: string,
  action: DecisionAction,
  comment?: string,
): Promise<DecideReportResult> {
  const user = await getCurrentUser();
  if (!isAdminUser(user) || !user) return { error: "forbidden" };

  if (typeof key !== "string" || typeof action !== "string" || !ACTIONS.includes(action)) return { error: "invalid" };
  if (comment !== undefined && (typeof comment !== "string" || comment.length > COMMENT_MAX)) return { error: "invalid" };

  let result;
  try {
    result = await decideReport(key, action, user.id, comment);
  } catch {
    // Lock contention (deadlock, transaction timeout): nothing was applied, the admin can retry.
    // decideReport does not throw once the decision is committed (mail failures are only logged).
    return { error: "busy" };
  }
  if (!result.ok) return { error: result.reason };

  sendInBackground(result.mails);
  // The decision is applied: a failure to read the queue must not look like a failed decision.
  const queue = await listQueue().catch(() => []);
  return { ok: true, next: queue[0]?.key ?? null };
}
