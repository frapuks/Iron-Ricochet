import { db } from "@/lib/db";

export type ThrottleRule = { key: string; limit: number; windowMs: number };

export const AUTH_WINDOW_MS = 15 * 60_000;
export const MAIL_WINDOW_MS = 3_600_000;
export const LOGIN_DEVICE_EMAIL_LIMIT = 10;
export const LOGIN_EMAIL_LIMIT = 30;
export const SIGNUP_TAKEN_DEVICE_LIMIT = 10;
export const MAIL_PER_EMAIL_LIMIT = 3;
export const EMAIL_CHANGE_PER_USER_LIMIT = 3;

/** True when any rule has at least `limit` events within its sliding window. */
export async function isThrottled(rules: ThrottleRule[], now: Date = new Date()): Promise<boolean> {
  for (const rule of rules) {
    const count = await db.authEvent.count({
      where: { key: rule.key, createdAt: { gt: new Date(now.getTime() - rule.windowMs) } },
    });
    if (count >= rule.limit) return true;
  }
  return false;
}

/** Inserts one row per key and purges every row older than the longest window, in one transaction. */
export async function recordAuthEvent(keys: string[], now: Date = new Date()): Promise<void> {
  const since = new Date(now.getTime() - MAIL_WINDOW_MS);
  await db.$transaction(async (tx) => {
    await tx.authEvent.deleteMany({ where: { createdAt: { lte: since } } });
    await tx.authEvent.createMany({ data: keys.map((key) => ({ key, createdAt: now })) });
  });
}

export async function clearAuthEvents(keys: string[]): Promise<void> {
  await db.authEvent.deleteMany({ where: { key: { in: keys } } });
}
