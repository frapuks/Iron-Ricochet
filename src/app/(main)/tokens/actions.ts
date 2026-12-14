"use server";

import { db } from "@/lib/db";
import { normalizeTokenCode } from "@/lib/token-code";
import { getCurrentUser } from "@/server/current-user";
import { markTokenSeen } from "@/server/my-tokens";

/** Silent by design: only a user who received a passage of the token can mark it seen. */
export async function markTokenSeenAction(code: string): Promise<void> {
  if (typeof code !== "string") return;
  const user = await getCurrentUser();
  if (!user) return;
  const normalized = normalizeTokenCode(code);
  if (!normalized) return;
  const token = await db.token.findUnique({ where: { code: normalized }, select: { id: true } });
  if (!token) return;
  const received = await db.passage.count({ where: { tokenId: token.id, receiver: { userId: user.id } } });
  if (received === 0) return;
  await markTokenSeen(user.id, token.id);
}
