import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { normalizeEmail } from "@/lib/auth-input";
import {
  AUTH_WINDOW_MS,
  LOGIN_EMAIL_LIMIT,
  MAIL_PER_EMAIL_LIMIT,
  MAIL_WINDOW_MS,
  isThrottled,
  recordAuthEvent,
} from "./auth-throttle";
import { renderEmail } from "./email-templates";
import { consumeEmailToken, emailLink, issueEmailToken } from "./email-tokens";
import { sendMail } from "./mailer";
import { hashPassword, verifyPassword } from "./password";
import { deleteUserSessions } from "./sessions";

type Locale = "fr" | "en";

/** Updates the account and every holder attached to it, so past passages show the new pseudonym. */
export async function updatePseudonym(userId: string, pseudonym: string): Promise<void> {
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { pseudonym } }),
    db.holder.updateMany({ where: { userId }, data: { pseudonym } }),
  ]);
}

export async function setUserLocale(userId: string, locale: Locale): Promise<void> {
  await db.user.update({ where: { id: userId }, data: { locale } });
}

/** Checks the current password; a wrong one counts as a failed login for that account. */
export async function checkCurrentPassword(
  user: { email: string; passwordHash: string },
  password: string,
  now: Date,
): Promise<boolean> {
  const key = `login:e:${user.email}`;
  const throttled = await isThrottled([{ key, limit: LOGIN_EMAIL_LIMIT, windowMs: AUTH_WINDOW_MS }], now);
  const ok = await verifyPassword(password, user.passwordHash);
  if (throttled) return false;
  if (!ok) await recordAuthEvent([key], now);
  return ok;
}

async function sendChangeEmail(user: { id: string; pseudonym: string; locale: Locale }, newEmail: string, now: Date) {
  const raw = await issueEmailToken(user.id, "CHANGE_EMAIL", { newEmail, now });
  const mail = await renderEmail("changeEmail", user.locale, {
    pseudonym: user.pseudonym,
    link: emailLink("/confirm-email", raw),
  });
  await sendMail({ to: newEmail, ...mail });
}

/**
 * Never reveals whether `newEmail` already has an account: both cases return ok after the same work,
 * and the mail (the slow part) is sent in the background.
 */
export async function requestEmailChange(
  userId: string,
  newEmail: string,
  currentPassword: string,
  now: Date = new Date(),
): Promise<{ ok: true } | { ok: false; reason: "wrongPassword" | "sameEmail" }> {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt) return { ok: false, reason: "wrongPassword" };
  if (!(await checkCurrentPassword(user, currentPassword, now))) return { ok: false, reason: "wrongPassword" };
  const target = normalizeEmail(newEmail);
  if (target === user.email) return { ok: false, reason: "sameEmail" };

  if (await isThrottled([{ key: `mail:${target}`, limit: MAIL_PER_EMAIL_LIMIT, windowMs: MAIL_WINDOW_MS }], now)) {
    return { ok: true };
  }
  await recordAuthEvent([`mail:${target}`], now);
  const taken = await db.user.findUnique({ where: { email: target }, select: { id: true } });
  if (!taken) {
    void sendChangeEmail(user, target, now).catch((e) => console.error("Could not send the email change link", e));
  }
  return { ok: true };
}

export async function confirmEmailChange(
  rawToken: string,
  now: Date = new Date(),
): Promise<{ ok: true } | { ok: false; reason: "invalid" | "emailTaken" }> {
  const consumed = await consumeEmailToken(rawToken, "CHANGE_EMAIL", now);
  if (!consumed || !consumed.newEmail) return { ok: false, reason: "invalid" };
  try {
    await db.user.update({
      where: { id: consumed.userId },
      data: { email: consumed.newEmail, emailVerified: true },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { ok: false, reason: "emailTaken" };
    }
    throw e;
  }
  return { ok: true };
}

export async function changePassword(
  userId: string,
  sessionId: string,
  currentPassword: string,
  newPassword: string,
  now: Date = new Date(),
): Promise<{ ok: true } | { ok: false; reason: "wrongPassword" }> {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt) return { ok: false, reason: "wrongPassword" };
  if (!(await checkCurrentPassword(user, currentPassword, now))) return { ok: false, reason: "wrongPassword" };
  await db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(newPassword) } });
  await deleteUserSessions(userId, sessionId);
  return { ok: true };
}

export type AccountExport = {
  exportedAt: string;
  profile: { email: string; pseudonym: string; locale: Locale; emailVerified: boolean; createdAt: string };
  passages: {
    token: string;
    role: "receiver" | "giver";
    type: string;
    date: string;
    locationLabel: string;
    locationPrecision: string;
    lat: number;
    lng: number;
    tokenOfTheMonthConsent: boolean;
  }[];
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
  const [passages, stories] = await Promise.all([
    db.passage.findMany({
      where: { OR: [{ receiver: { userId } }, { giver: { userId } }] },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      include: { token: { select: { code: true } }, receiver: { select: { userId: true } } },
    }),
    db.story.findMany({
      where: { author: { userId } },
      orderBy: { createdAt: "asc" },
      include: {
        passage: { select: { token: { select: { code: true } } } },
        versions: { orderBy: { createdAt: "asc" } },
      },
    }),
  ]);
  return {
    exportedAt: now.toISOString(),
    profile: {
      email: user.email,
      pseudonym: user.pseudonym,
      locale: user.locale,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt.toISOString(),
    },
    passages: passages.map((p) => ({
      token: p.token.code,
      role: p.receiver.userId === userId ? "receiver" : "giver",
      type: p.type,
      date: p.date.toISOString().slice(0, 10),
      locationLabel: p.locationLabel,
      locationPrecision: p.locationPrecision,
      lat: p.lat,
      lng: p.lng,
      tokenOfTheMonthConsent: p.tokenOfTheMonthConsent,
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
