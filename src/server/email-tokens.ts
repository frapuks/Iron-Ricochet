import type { EmailTokenType } from "@/generated/prisma/client";
import { getAppUrl } from "@/lib/app-url";
import { db } from "@/lib/db";
import { generateSessionToken, hashSessionToken, isValidSessionToken } from "@/lib/session-cookie";

export const EMAIL_TOKEN_TTL_MS: Record<EmailTokenType, number> = {
  VERIFY_EMAIL: 7 * 86_400_000,
  RESET_PASSWORD: 3_600_000,
  CHANGE_EMAIL: 86_400_000,
};

/** Returns the raw token (for the link); only its hash is stored. Replaces the user's unused tokens of that type. */
export async function issueEmailToken(
  userId: string,
  type: EmailTokenType,
  options: { newEmail?: string; now?: Date } = {},
): Promise<string> {
  const now = options.now ?? new Date();
  const raw = generateSessionToken();
  const tokenHash = await hashSessionToken(raw);
  await db.$transaction(async (tx) => {
    await tx.emailToken.deleteMany({ where: { userId, type, usedAt: null } });
    await tx.emailToken.create({
      data: {
        userId,
        type,
        tokenHash,
        newEmail: options.newEmail ?? null,
        createdAt: now,
        expiresAt: new Date(now.getTime() + EMAIL_TOKEN_TTL_MS[type]),
      },
    });
  });
  return raw;
}

/**
 * Cancels a pending address change. Called when the password changes: a link asked for by someone
 * who knew the old password (or who signed up with this address first) must not move the account
 * to their address afterwards.
 */
export async function revokePendingEmailChanges(userId: string): Promise<void> {
  await db.emailToken.deleteMany({ where: { userId, type: "CHANGE_EMAIL", usedAt: null } });
}

/** Atomic: of two concurrent calls with the same token, only one succeeds. */
export async function consumeEmailToken(
  raw: string,
  type: EmailTokenType,
  now: Date = new Date(),
): Promise<{ userId: string; newEmail: string | null } | null> {
  if (!isValidSessionToken(raw)) return null;
  const tokenHash = await hashSessionToken(raw);
  const { count } = await db.emailToken.updateMany({
    where: { tokenHash, type, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  });
  if (count !== 1) return null;
  const row = await db.emailToken.findUnique({ where: { tokenHash } });
  return row ? { userId: row.userId, newEmail: row.newEmail } : null;
}

/** Read-only check (reset page). */
export async function isEmailTokenValid(
  raw: string,
  type: EmailTokenType,
  now: Date = new Date(),
): Promise<boolean> {
  if (!isValidSessionToken(raw)) return false;
  const row = await db.emailToken.findFirst({
    where: { tokenHash: await hashSessionToken(raw), type, usedAt: null, expiresAt: { gt: now } },
    select: { id: true },
  });
  return row !== null;
}

export function emailLink(path: "/verify-email" | "/reset-password" | "/confirm-email", raw: string): string {
  return `${getAppUrl()}${path}?token=${raw}`;
}
