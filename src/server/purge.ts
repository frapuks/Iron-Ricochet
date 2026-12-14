import { db } from "@/lib/db";

export const NOTIFICATION_RETENTION_DAYS = 365;
/** A used email token is kept this long after use, so a double click on a link still gets a clear answer. */
export const USED_EMAIL_TOKEN_GRACE_MS = 86_400_000;

/** Nightly purge of spent email tokens, expired sessions and old notifications. */
export async function purgeExpiredData(now: Date): Promise<{ emailTokens: number; sessions: number; notifications: number }> {
  const [emailTokens, sessions, notifications] = await Promise.all([
    db.emailToken.deleteMany({
      where: {
        OR: [{ usedAt: { lt: new Date(now.getTime() - USED_EMAIL_TOKEN_GRACE_MS) } }, { expiresAt: { lt: now } }],
      },
    }),
    db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.notification.deleteMany({
      where: { createdAt: { lt: new Date(now.getTime() - NOTIFICATION_RETENTION_DAYS * 86_400_000) } },
    }),
  ]);
  return { emailTokens: emailTokens.count, sessions: sessions.count, notifications: notifications.count };
}
