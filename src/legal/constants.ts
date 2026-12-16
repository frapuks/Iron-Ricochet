import { DEVICE_COOKIE, DEVICE_COOKIE_MAX_AGE } from "@/lib/device-cookie";
import { HOLDER_COOKIE, HOLDER_COOKIE_MAX_AGE } from "@/lib/holder-key";
import { SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/session-cookie";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, type Locale } from "@/i18n/config";
import { THEME_COOKIE, THEME_COOKIE_MAX_AGE } from "@/lib/theme";
import { EMAIL_TOKEN_TTL_MS } from "@/server/email-tokens";
import { REVERSE_DECIMALS } from "@/server/places";
import {
  ANTI_ABUSE_RETENTION_MS,
  MODERATION_LOG_RETENTION_DAYS,
  NOTIFICATION_RETENTION_DAYS,
  REPORT_RETENTION_DAYS,
  USED_EMAIL_TOKEN_GRACE_MS,
} from "@/server/purge";
import { AUTO_HIDE_DISTINCT_PEOPLE, REPORT_PERSON_DAILY_LIMIT } from "@/server/reports";

// SERVER-ONLY: this module imports server modules (and through them the Prisma client), and so do
// fr.ts, en.ts and index.ts. Never import any of them from a client component.
// Kept apart from index.ts so the locale modules can use these values without an import cycle.

export const TO_FILL: Record<Locale, string> = { fr: "[à compléter]", en: "[to be completed]" };
export const LEGAL_UPDATED = "2026-12-15";
export const REPO_URL = "https://github.com/frapuks/Iron-Ricochet";

const DAY_S = 86_400;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/** Every figure the legal text states, read from the code that enforces it. */
export const FIGURES = {
  cookies: {
    device: { name: DEVICE_COOKIE, days: DEVICE_COOKIE_MAX_AGE / DAY_S },
    holder: { name: HOLDER_COOKIE, days: HOLDER_COOKIE_MAX_AGE / DAY_S },
    session: { name: SESSION_COOKIE, days: SESSION_MAX_AGE / DAY_S },
    locale: { name: LOCALE_COOKIE, days: LOCALE_COOKIE_MAX_AGE / DAY_S },
    theme: { name: THEME_COOKIE, days: THEME_COOKIE_MAX_AGE / DAY_S },
  },
  sessionDays: SESSION_MAX_AGE / DAY_S,
  notificationDays: NOTIFICATION_RETENTION_DAYS,
  reportYears: REPORT_RETENTION_DAYS / 365,
  moderationLogYears: MODERATION_LOG_RETENTION_DAYS / 365,
  /** Matches BACKUP_KEEP_DAYS in .env.example: change both together. */
  backupDays: 14,
  /** Matches the reverse proxy log rotation described in docs/deploiement.md, not enforced by this code. */
  proxyLogDays: 14,
  resetLinkHours: EMAIL_TOKEN_TTL_MS.RESET_PASSWORD / HOUR_MS,
  verifyLinkDays: EMAIL_TOKEN_TTL_MS.VERIFY_EMAIL / DAY_MS,
  changeEmailLinkHours: EMAIL_TOKEN_TTL_MS.CHANGE_EMAIL / HOUR_MS,
  usedLinkHours: USED_EMAIL_TOKEN_GRACE_MS / HOUR_MS,
  antiAbuseHours: ANTI_ABUSE_RETENTION_MS / HOUR_MS,
  /** Decimals kept on a position sent to Nominatim. */
  nominatimDecimals: REVERSE_DECIMALS,
  autoHideReports: AUTO_HIDE_DISTINCT_PEOPLE,
  reportsPerDay: REPORT_PERSON_DAILY_LIMIT,
  /** Target set by the spec (6.5), not enforced by code. */
  moderationHours: 72,
  /** Spec 6.7: age of digital consent in France. */
  minAge: 15,
} as const;
