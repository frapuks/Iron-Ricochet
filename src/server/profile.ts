import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { normalizeEmail } from "@/lib/auth-input";
import { maskEmail } from "@/lib/mask-email";
import {
  AUTH_WINDOW_MS,
  EMAIL_CHANGE_PER_USER_LIMIT,
  LOGIN_EMAIL_LIMIT,
  MAIL_PER_EMAIL_LIMIT,
  MAIL_WINDOW_MS,
  isThrottled,
  recordAuthEvent,
} from "./auth-throttle";
import { renderEmail } from "./email-templates";
import { consumeEmailToken, emailLink, issueEmailToken, revokePendingEmailChanges } from "./email-tokens";
import { describeMailError, sendMail, type MailMessage } from "./mailer";
import { hashPassword, verifyPassword } from "./password";
import { deleteUserSessions } from "./sessions";

type Locale = "fr" | "en";

const samePseudonym = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Updates the account and every holder attached to it, so past passages show the new pseudonym.
 * A new pseudonym clears any moderation mask; the masked one typed again is refused, or it would lift the mask.
 */
export async function updatePseudonym(
  userId: string,
  pseudonym: string,
): Promise<{ ok: true } | { ok: false; reason: "samePseudonym" }> {
  return db.$transaction(async (tx) => {
    // Locked so a moderation decision on this account cannot slip between the check and the update.
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { pseudonym: true, pseudonymMasked: true } });
    if (user.pseudonymMasked && samePseudonym(user.pseudonym, pseudonym)) return { ok: false, reason: "samePseudonym" } as const;
    await tx.user.update({ where: { id: userId }, data: { pseudonym, pseudonymMasked: false } });
    await tx.holder.updateMany({ where: { userId }, data: { pseudonym, pseudonymMasked: false } });
    return { ok: true } as const;
  });
}

export async function setUserLocale(userId: string, locale: Locale): Promise<void> {
  await db.user.update({ where: { id: userId }, data: { locale } });
}

/** The global alerts switch: off stops every push and email, the per-token switches are kept for later. */
export async function setAlertsEnabled(userId: string, enabled: boolean): Promise<void> {
  await db.user.update({ where: { id: userId }, data: { alertsEnabled: enabled } });
}

export type PasswordCheck = "ok" | "wrongPassword" | "throttled";

/** Checks the current password; a wrong one counts as a failed login for that account. */
export async function checkCurrentPassword(
  user: { email: string; passwordHash: string },
  password: string,
  now: Date,
): Promise<PasswordCheck> {
  const key = `login:e:${user.email}`;
  const throttled = await isThrottled([{ key, limit: LOGIN_EMAIL_LIMIT, windowMs: AUTH_WINDOW_MS }], now);
  const ok = await verifyPassword(password, user.passwordHash);
  if (throttled) return "throttled";
  if (!ok) {
    await recordAuthEvent([key], now);
    return "wrongPassword";
  }
  return "ok";
}

async function sendChangeEmail(
  user: { id: string; pseudonym: string; pseudonymMasked: boolean; locale: Locale },
  newEmail: string,
  now: Date,
) {
  const raw = await issueEmailToken(user.id, "CHANGE_EMAIL", { newEmail, now });
  const mail = await renderEmail("changeEmail", user.locale, {
    // A masked pseudonym is never used to greet its owner.
    pseudonym: user.pseudonymMasked ? null : user.pseudonym,
    link: emailLink("/confirm-email", raw),
  });
  await sendMail({ to: newEmail, ...mail });
}

/**
 * Never reveals whether `newEmail` already has an account: both cases return ok after the same work,
 * and the mail (the slow part) is sent in the background. The requester is limited to 3 requests an
 * hour; an address's own mail quota is spent only when a mail is actually sent to it, so asking for
 * someone else's address cannot block their password reset.
 */
export async function requestEmailChange(
  userId: string,
  newEmail: string,
  currentPassword: string,
  now: Date = new Date(),
): Promise<{ ok: true } | { ok: false; reason: "wrongPassword" | "throttled" | "sameEmail" }> {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt) return { ok: false, reason: "wrongPassword" };
  const check = await checkCurrentPassword(user, currentPassword, now);
  if (check !== "ok") return { ok: false, reason: check };
  const target = normalizeEmail(newEmail);
  if (target === user.email) return { ok: false, reason: "sameEmail" };

  const requesterKey = `emailchange:${user.id}`;
  const requesterThrottled = await isThrottled(
    [{ key: requesterKey, limit: EMAIL_CHANGE_PER_USER_LIMIT, windowMs: MAIL_WINDOW_MS }],
    now,
  );
  await recordAuthEvent([requesterKey], now);
  if (requesterThrottled) return { ok: true };
  if (await isThrottled([{ key: `mail:${target}`, limit: MAIL_PER_EMAIL_LIMIT, windowMs: MAIL_WINDOW_MS }], now)) {
    return { ok: true };
  }
  const taken = await db.user.findUnique({ where: { email: target }, select: { id: true } });
  if (!taken) {
    await recordAuthEvent([`mail:${target}`], now);
    void sendChangeEmail(user, target, now).catch((e) =>
      console.error("Could not send the email change link:", describeMailError(e)),
    );
  }
  return { ok: true };
}

export async function confirmEmailChange(
  rawToken: string,
  now: Date = new Date(),
): Promise<{ ok: true; mails: MailMessage[] } | { ok: false; reason: "invalid" | "emailTaken" }> {
  const consumed = await consumeEmailToken(rawToken, "CHANGE_EMAIL", now);
  if (!consumed || !consumed.newEmail) return { ok: false, reason: "invalid" };
  const newEmail = consumed.newEmail;
  try {
    const old = await db.$transaction(async (tx) => {
      const before = await tx.user.findUniqueOrThrow({
        where: { id: consumed.userId },
        select: { email: true, locale: true, pseudonym: true, pseudonymMasked: true },
      });
      await tx.user.update({
        where: { id: consumed.userId },
        data: { email: newEmail, emailVerified: true },
      });
      // Links sent to the old address stop working with it.
      await tx.emailToken.deleteMany({
        where: { userId: consumed.userId, type: { in: ["RESET_PASSWORD", "VERIFY_EMAIL"] }, usedAt: null },
      });
      return before;
    });
    const mail = await renderEmail("emailChanged", old.locale, {
      // A masked pseudonym is never used to greet its owner.
      pseudonym: old.pseudonymMasked ? null : old.pseudonym,
      values: { email: maskEmail(newEmail) },
    });
    return { ok: true, mails: [{ to: old.email, ...mail }] };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { ok: false, reason: "emailTaken" };
    }
    throw e;
  }
}

export async function changePassword(
  userId: string,
  sessionId: string,
  currentPassword: string,
  newPassword: string,
  now: Date = new Date(),
): Promise<{ ok: true } | { ok: false; reason: "wrongPassword" | "throttled" }> {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt) return { ok: false, reason: "wrongPassword" };
  const check = await checkCurrentPassword(user, currentPassword, now);
  if (check !== "ok") return { ok: false, reason: check };
  await db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(newPassword) } });
  await deleteUserSessions(userId, sessionId);
  await revokePendingEmailChanges(userId);
  return { ok: true };
}

export type AccountExport = {
  exportedAt: string;
  /** The stored pseudonym, even when moderation masked it: it is the owner's own data. */
  profile: {
    email: string;
    pseudonym: string;
    pseudonymMasked: boolean;
    locale: Locale;
    emailVerified: boolean;
    alertsEnabled: boolean;
    createdAt: string;
  };
  passages: {
    token: string;
    role: "receiver" | "giver";
    /** The pseudonym the passage was published under on the user's side, as stored (even when masked). Null when anonymous. */
    pseudonym: string | null;
    pseudonymMasked: boolean;
    type: string;
    date: string;
    locationLabel: string;
    locationPrecision: string;
    lat: number;
    lng: number;
    /** Only for passages the user received: it is the receiver's choice. */
    tokenOfTheMonthConsent?: boolean;
  }[];
  alerts: { code: string; push: boolean; email: boolean }[];
  /** Oldest first. */
  notifications: { type: string; read: boolean; createdAt: string }[];
  /** Only the push service host: never the keys or the full endpoint. */
  pushDevices: { service: string; createdAt: string }[];
  /** The reports this account filed. */
  reports: { reason: string; explanation: string; status: string; email: string; createdAt: string }[];
  stories: {
    token: string;
    role: string;
    text: string;
    language: Locale;
    hidden: boolean;
    createdAt: string;
    editedAt: string | null;
    versions: { text: string; createdAt: string }[];
  }[];
};

/** Everything the account owns, as plain data: no hashes, no browser keys. */
export async function buildAccountExport(userId: string, now: Date = new Date()): Promise<AccountExport> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const [passages, stories, alerts, notifications, devices, reports] = await Promise.all([
    db.passage.findMany({
      where: { OR: [{ receiver: { userId } }, { giver: { userId } }] },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      include: {
        token: { select: { code: true } },
        receiver: { select: { userId: true, pseudonym: true, pseudonymMasked: true } },
        giver: { select: { pseudonym: true, pseudonymMasked: true } },
      },
    }),
    db.story.findMany({
      where: { author: { userId } },
      orderBy: { createdAt: "asc" },
      include: {
        passage: { select: { token: { select: { code: true } } } },
        versions: { orderBy: { createdAt: "asc" } },
      },
    }),
    db.tokenSubscription.findMany({
      where: { userId },
      select: { push: true, email: true, token: { select: { code: true } } },
      orderBy: { token: { code: "asc" } },
    }),
    db.notification.findMany({
      where: { userId },
      select: { type: true, read: true, createdAt: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
    db.pushSubscription.findMany({
      where: { userId },
      select: { endpoint: true, createdAt: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
    db.report.findMany({
      where: { reporterUserId: userId },
      select: { reason: true, explanation: true, status: true, email: true, createdAt: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
  ]);
  return {
    exportedAt: now.toISOString(),
    profile: {
      email: user.email,
      pseudonym: user.pseudonym,
      pseudonymMasked: user.pseudonymMasked,
      locale: user.locale,
      emailVerified: user.emailVerified,
      alertsEnabled: user.alertsEnabled,
      createdAt: user.createdAt.toISOString(),
    },
    passages: passages.map((p) => {
      const received = p.receiver.userId === userId;
      const own = received ? p.receiver : p.giver;
      return {
        token: p.token.code,
        role: received ? "receiver" : "giver",
        pseudonym: own?.pseudonym ?? null,
        pseudonymMasked: own?.pseudonymMasked ?? false,
        type: p.type,
        date: p.date.toISOString().slice(0, 10),
        locationLabel: p.locationLabel,
        locationPrecision: p.locationPrecision,
        lat: p.lat,
        lng: p.lng,
        ...(received ? { tokenOfTheMonthConsent: p.tokenOfTheMonthConsent } : {}),
      };
    }),
    alerts: alerts.map((a) => ({ code: a.token.code, push: a.push, email: a.email })),
    notifications: notifications.map((n) => ({ type: n.type, read: n.read, createdAt: n.createdAt.toISOString() })),
    pushDevices: devices.map((d) => ({ service: new URL(d.endpoint).hostname, createdAt: d.createdAt.toISOString() })),
    reports: reports.map((r) => ({
      reason: r.reason,
      explanation: r.explanation,
      status: r.status,
      email: r.email,
      createdAt: r.createdAt.toISOString(),
    })),
    stories: stories.map((s) => ({
      token: s.passage.token.code,
      role: s.authorRole,
      text: s.text,
      language: s.language,
      hidden: s.hidden,
      createdAt: s.createdAt.toISOString(),
      editedAt: s.editedAt?.toISOString() ?? null,
      versions: s.versions.map((v) => ({ text: v.text, createdAt: v.createdAt.toISOString() })),
    })),
  };
}
