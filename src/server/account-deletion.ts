import { db } from "@/lib/db";
import { checkCurrentPassword } from "./profile";

export type DeletionMode = "erase" | "keepAnonymous";

/**
 * Deletes the account. The holders (and so the passages) stay, anonymised: no pseudonym, no account,
 * no browser recognition. In `erase` mode the stories written by those holders go too (versions and
 * photos cascade). Admins cannot delete themselves here.
 */
export async function deleteAccount(userId: string, mode: DeletionMode): Promise<{ ok: true } | { ok: false; reason: "admin" }> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!user || user.role === "ADMIN") return { ok: false, reason: "admin" };
  await db.$transaction([
    ...(mode === "erase" ? [db.story.deleteMany({ where: { author: { userId } } })] : []),
    db.holder.updateMany({ where: { userId }, data: { userId: null, pseudonym: null, browserToken: null } }),
    db.user.delete({ where: { id: userId } }),
  ]);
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
