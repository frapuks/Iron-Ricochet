import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { checkCurrentPassword } from "./profile";

export type DeletionMode = "erase" | "keepAnonymous";

/**
 * The deletion itself, inside the caller's transaction. The holders (and so the passages) stay,
 * anonymised: no pseudonym, no account, no browser recognition. In `erase` mode the stories written
 * by those holders go too (versions and photos cascade). The caller checks the role.
 */
export async function eraseAccountInTx(tx: Prisma.TransactionClient, userId: string, mode: DeletionMode): Promise<void> {
  if (mode === "erase") await tx.story.deleteMany({ where: { author: { userId } } });
  await tx.holder.updateMany({ where: { userId }, data: { userId: null, pseudonym: null, browserToken: null, pseudonymMasked: false } });
  await tx.user.delete({ where: { id: userId } });
}

/** Deletes the account (see eraseAccountInTx). Admins cannot delete themselves here. */
export async function deleteAccount(userId: string, mode: DeletionMode): Promise<{ ok: true } | { ok: false; reason: "admin" }> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!user || user.role === "ADMIN") return { ok: false, reason: "admin" };
  await db.$transaction((tx) => eraseAccountInTx(tx, userId, mode));
  return { ok: true };
}

/** Checks the password (a wrong one counts as a failed login), then deletes the account. */
export async function deleteAccountWithPassword(
  userId: string,
  password: string,
  mode: DeletionMode,
): Promise<{ ok: true } | { ok: false; reason: "wrongPassword" | "throttled" | "admin" }> {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt) return { ok: false, reason: "wrongPassword" };
  const check = await checkCurrentPassword(user, password, new Date());
  if (check !== "ok") return { ok: false, reason: check };
  return deleteAccount(userId, mode);
}
