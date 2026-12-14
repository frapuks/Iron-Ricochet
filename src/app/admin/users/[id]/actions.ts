"use server";

import { redirect } from "next/navigation";
import { isAdminUser } from "@/server/admin-guard";
import { getCurrentUser } from "@/server/current-user";
import { deleteUserByAdmin } from "@/server/moderation";

const COMMENT_MAX = 500;

export type DeleteUserResult = { error: "forbidden" | "invalid" | "notFound" | "admin" | "busy" };

export async function deleteUserAction(userId: string, comment?: string): Promise<DeleteUserResult> {
  const user = await getCurrentUser();
  if (!isAdminUser(user) || !user) return { error: "forbidden" };

  if (typeof userId !== "string" || userId.length === 0 || userId.length > 64) return { error: "invalid" };
  if (comment !== undefined && (typeof comment !== "string" || comment.length > COMMENT_MAX)) return { error: "invalid" };

  let result;
  try {
    result = await deleteUserByAdmin(userId, user.id, comment);
  } catch {
    // Lock contention (deadlock, transaction timeout): nothing was applied, the admin can retry.
    return { error: "busy" };
  }
  if (!result.ok) return { error: result.reason };
  redirect("/admin/users");
}
