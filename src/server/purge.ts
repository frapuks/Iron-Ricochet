import { db } from "@/lib/db";
import { AUTH_WINDOW_MS, MAIL_WINDOW_MS } from "./auth-throttle";
import { LOOKUP_WINDOW_MS } from "./lookup-limit";

export const NOTIFICATION_RETENTION_DAYS = 365;
/** A decided report is kept this long after its decision; an open one stays until it is decided. */
export const REPORT_RETENTION_DAYS = 365;
/** Moderation decisions (the moderation log) are kept this long. */
export const MODERATION_LOG_RETENTION_DAYS = 3 * 365;
/** A used email token is kept this long after use, so a double click on a link still gets a clear answer. */
export const USED_EMAIL_TOKEN_GRACE_MS = 86_400_000;

/** Anti-abuse counters older than their longest window count for nothing, so the nightly purge drops them. */
export const ANTI_ABUSE_RETENTION_MS = Math.max(LOOKUP_WINDOW_MS, AUTH_WINDOW_MS, MAIL_WINDOW_MS);

const DAY_MS = 86_400_000;
const daysBefore = (now: Date, days: number) => new Date(now.getTime() - days * DAY_MS);

/**
 * Nightly purge of spent email tokens, expired sessions, old notifications, anti-abuse counters,
 * and decided reports and moderation decisions past their retention.
 */
export async function purgeExpiredData(now: Date): Promise<{
  emailTokens: number;
  sessions: number;
  notifications: number;
  lookupFailures: number;
  authEvents: number;
  reports: number;
  moderationDecisions: number;
}> {
  const abuseCutoff = new Date(now.getTime() - ANTI_ABUSE_RETENTION_MS);
  const reportCutoff = daysBefore(now, REPORT_RETENTION_DAYS);
  const [emailTokens, sessions, notifications, lookupFailures, authEvents, reports, moderationDecisions] =
    await Promise.all([
      db.emailToken.deleteMany({
        where: {
          OR: [{ usedAt: { lt: new Date(now.getTime() - USED_EMAIL_TOKEN_GRACE_MS) } }, { expiresAt: { lt: now } }],
        },
      }),
      db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
      db.notification.deleteMany({ where: { createdAt: { lt: daysBefore(now, NOTIFICATION_RETENTION_DAYS) } } }),
      db.tokenLookupFailure.deleteMany({ where: { createdAt: { lt: abuseCutoff } } }),
      db.authEvent.deleteMany({ where: { createdAt: { lt: abuseCutoff } } }),
      db.report.deleteMany({
        where: {
          status: { not: "OPEN" },
          OR: [{ resolvedAt: { lt: reportCutoff } }, { resolvedAt: null, createdAt: { lt: reportCutoff } }],
        },
      }),
      // Reports point to their decision with ON DELETE SET NULL, so the two deletions are independent.
      db.moderationDecision.deleteMany({
        where: { createdAt: { lt: daysBefore(now, MODERATION_LOG_RETENTION_DAYS) } },
      }),
    ]);
  return {
    emailTokens: emailTokens.count,
    sessions: sessions.count,
    notifications: notifications.count,
    lookupFailures: lookupFailures.count,
    authEvents: authEvents.count,
    reports: reports.count,
    moderationDecisions: moderationDecisions.count,
  };
}
