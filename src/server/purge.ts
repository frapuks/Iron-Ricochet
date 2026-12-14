import { db } from "@/lib/db";
import { AUTH_WINDOW_MS, MAIL_WINDOW_MS } from "./auth-throttle";
import { LOOKUP_WINDOW_MS } from "./lookup-limit";

export const NOTIFICATION_RETENTION_DAYS = 365;
/** A used email token is kept this long after use, so a double click on a link still gets a clear answer. */
export const USED_EMAIL_TOKEN_GRACE_MS = 86_400_000;

/** Anti-abuse counters older than their longest window count for nothing, so the nightly purge drops them. */
export const ANTI_ABUSE_RETENTION_MS = Math.max(LOOKUP_WINDOW_MS, AUTH_WINDOW_MS, MAIL_WINDOW_MS);

/** Nightly purge of spent email tokens, expired sessions and old notifications. */
export async function purgeExpiredData(now: Date): Promise<{
  emailTokens: number;
  sessions: number;
  notifications: number;
  lookupFailures: number;
  authEvents: number;
}> {
  const abuseCutoff = new Date(now.getTime() - ANTI_ABUSE_RETENTION_MS);
  const [emailTokens, sessions, notifications, lookupFailures, authEvents] = await Promise.all([
    db.emailToken.deleteMany({
      where: {
        OR: [{ usedAt: { lt: new Date(now.getTime() - USED_EMAIL_TOKEN_GRACE_MS) } }, { expiresAt: { lt: now } }],
      },
    }),
    db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.notification.deleteMany({
      where: { createdAt: { lt: new Date(now.getTime() - NOTIFICATION_RETENTION_DAYS * 86_400_000) } },
    }),
    db.tokenLookupFailure.deleteMany({ where: { createdAt: { lt: abuseCutoff } } }),
    db.authEvent.deleteMany({ where: { createdAt: { lt: abuseCutoff } } }),
  ]);
  return {
    emailTokens: emailTokens.count,
    sessions: sessions.count,
    notifications: notifications.count,
    lookupFailures: lookupFailures.count,
    authEvents: authEvents.count,
  };
}
