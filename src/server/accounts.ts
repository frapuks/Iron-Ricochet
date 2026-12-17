import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { displayNameOf, type DisplayName } from "@/lib/display-name";
import { normalizeEmail, type LoginData, type SignupData } from "@/lib/auth-input";
import {
  AUTH_WINDOW_MS,
  LOGIN_DEVICE_EMAIL_LIMIT,
  LOGIN_EMAIL_LIMIT,
  MAIL_PER_EMAIL_LIMIT,
  MAIL_WINDOW_MS,
  SIGNUP_TAKEN_DEVICE_LIMIT,
  clearAuthEvents,
  isThrottled,
  recordAuthEvent,
} from "./auth-throttle";
import { renderEmail } from "./email-templates";
import { consumeEmailToken, emailLink, issueEmailToken, revokePendingEmailChanges } from "./email-tokens";
import { describeMailError, sendMail } from "./mailer";
import { hashPassword, verifyPassword } from "./password";
import { deleteUserSessions } from "./sessions";

type Locale = "fr" | "en";

const mailRule = (email: string) => ({
  key: `mail:${email}`,
  limit: MAIL_PER_EMAIL_LIMIT,
  windowMs: MAIL_WINDOW_MS,
});

export async function signUp(
  input: SignupData & { pseudonym: string },
  ctx: { deviceId: string; locale: Locale; /** The pseudonym comes from a holder masked by moderation. */ pseudonymMasked?: boolean },
  now: Date = new Date(),
): Promise<{ ok: true; userId: string } | { ok: false; reason: "emailTaken" | "throttled" }> {
  const takenKey = `signup:taken:${ctx.deviceId}`;
  if (await isThrottled([{ key: takenKey, limit: SIGNUP_TAKEN_DEVICE_LIMIT, windowMs: AUTH_WINDOW_MS }], now)) {
    return { ok: false, reason: "throttled" };
  }
  const email = normalizeEmail(input.email);
  const taken = async () => {
    await recordAuthEvent([takenKey], now);
    return { ok: false, reason: "emailTaken" } as const;
  };
  if (await db.user.findUnique({ where: { email }, select: { id: true } })) return taken();

  const passwordHash = await hashPassword(input.password);
  let userId: string;
  try {
    const user = await db.user.create({
      data: {
        email,
        passwordHash,
        pseudonym: input.pseudonym,
        pseudonymMasked: ctx.pseudonymMasked ?? false,
        locale: ctx.locale,
        emailVerified: false,
      },
      select: { id: true },
    });
    userId = user.id;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return taken();
    throw e;
  }
  // In the background, like the other mails: signing up does not wait for the SMTP server.
  void sendVerificationEmail(userId, now).catch((e) =>
    console.error("Could not send the verification email:", describeMailError(e)),
  );
  return { ok: true, userId };
}

export async function logIn(
  input: LoginData,
  ctx: { deviceId: string },
  now: Date = new Date(),
): Promise<{ ok: true; userId: string; locale: Locale } | { ok: false; reason: "invalid" | "throttled" }> {
  const email = normalizeEmail(input.email);
  const deviceKey = `login:de:${ctx.deviceId}:${email}`;
  const emailKey = `login:e:${email}`;
  const throttled = await isThrottled(
    [
      { key: deviceKey, limit: LOGIN_DEVICE_EMAIL_LIMIT, windowMs: AUTH_WINDOW_MS },
      { key: emailKey, limit: LOGIN_EMAIL_LIMIT, windowMs: AUTH_WINDOW_MS },
    ],
    now,
  );
  const user = throttled
    ? null
    : await db.user.findUnique({
        where: { email },
        select: { id: true, passwordHash: true, locale: true, deletedAt: true },
      });
  const active = user && !user.deletedAt ? user : null;
  // Always do the hashing work so timing does not reveal whether the account exists or is throttled.
  const passwordOk = await verifyPassword(input.password, active?.passwordHash ?? null);
  if (throttled) return { ok: false, reason: "throttled" };
  if (!active || !passwordOk) {
    await recordAuthEvent([deviceKey, emailKey], now);
    return { ok: false, reason: "invalid" };
  }
  await clearAuthEvents([deviceKey]);
  return { ok: true, userId: active.id, locale: active.locale };
}

export async function requestPasswordReset(email: string, now: Date = new Date()): Promise<void> {
  const normalized = normalizeEmail(email);
  try {
    if (await isThrottled([mailRule(normalized)], now)) return;
    const user = await db.user.findUnique({ where: { email: normalized } });
    if (!user || user.deletedAt) return;
    await recordAuthEvent([`mail:${normalized}`], now);
    const raw = await issueEmailToken(user.id, "RESET_PASSWORD", { now });
    const mail = await renderEmail("resetPassword", user.locale, {
      pseudonym: user.pseudonymMasked ? null : user.pseudonym,
      link: emailLink("/reset-password", raw),
    });
    await sendMail({ to: user.email, ...mail });
  } catch (e) {
    console.error("Could not send the password reset email:", describeMailError(e));
  }
}

export async function resetPassword(
  rawToken: string,
  newPassword: string,
  now: Date = new Date(),
): Promise<{ ok: true; userId: string; locale: Locale } | { ok: false }> {
  const consumed = await consumeEmailToken(rawToken, "RESET_PASSWORD", now);
  if (!consumed) return { ok: false };
  const user = await db.user.update({
    where: { id: consumed.userId },
    data: { passwordHash: await hashPassword(newPassword), emailVerified: true },
    select: { email: true, locale: true },
  });
  await deleteUserSessions(consumed.userId);
  await revokePendingEmailChanges(consumed.userId);
  // The owner proved control of the address: earlier failed logins no longer count against it.
  await clearAuthEvents([`login:e:${user.email}`]);
  return { ok: true, userId: consumed.userId, locale: user.locale };
}

export async function verifyEmail(rawToken: string, now: Date = new Date()): Promise<boolean> {
  const consumed = await consumeEmailToken(rawToken, "VERIFY_EMAIL", now);
  if (!consumed) return false;
  await db.user.update({ where: { id: consumed.userId }, data: { emailVerified: true } });
  return true;
}

export async function sendVerificationEmail(userId: string, now: Date = new Date()): Promise<void> {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.emailVerified) return;
  if (await isThrottled([mailRule(user.email)], now)) return;
  await recordAuthEvent([`mail:${user.email}`], now);
  const raw = await issueEmailToken(user.id, "VERIFY_EMAIL", { now });
  const mail = await renderEmail("verifyEmail", user.locale, {
    pseudonym: user.pseudonymMasked ? null : user.pseudonym,
    link: emailLink("/verify-email", raw),
  });
  await sendMail({ to: user.email, ...mail });
}

export type AttachableHolder = { holderId: string; pseudonym: DisplayName; code: string; date: string };

export async function listAttachableHolders(keyHash: string): Promise<AttachableHolder[]> {
  const holders = await db.holder.findMany({
    where: { browserToken: keyHash, userId: null, pseudonym: { not: null } },
    include: {
      receivedPassages: {
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        take: 1,
        include: { token: { select: { code: true } } },
      },
    },
  });
  return holders
    .filter((h) => h.pseudonym != null && h.receivedPassages.length > 0)
    .sort((a, b) => {
      const pa = a.receivedPassages[0];
      const pb = b.receivedPassages[0];
      return pb.date.getTime() - pa.date.getTime() || pb.createdAt.getTime() - pa.createdAt.getTime();
    })
    .map((h) => ({
      holderId: h.id,
      pseudonym: displayNameOf(h),
      code: h.receivedPassages[0].token.code,
      date: h.receivedPassages[0].date.toISOString().slice(0, 10),
    }));
}

/**
 * R7: a masked account's mask covers every holder of the account, including the ones attached later.
 * The user row is locked so a moderation decision on the account cannot interleave.
 */
async function attachWhere(userId: string, where: Prisma.HolderWhereInput): Promise<number> {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { pseudonymMasked: true } });
    const { count } = await tx.holder.updateMany({
      where,
      data: user.pseudonymMasked ? { userId, pseudonymMasked: true } : { userId },
    });
    return count;
  });
}

export async function attachBrowserHolders(userId: string, keyHash: string): Promise<number> {
  // Same set as listAttachableHolders: a pseudonym and at least one received passage.
  return attachWhere(userId, { browserToken: keyHash, userId: null, pseudonym: { not: null }, receivedPassages: { some: {} } });
}

/** The holder of this token's latest passage when this browser owns it, unattached, with a pseudonym. */
export async function findBrowserCurrentHolder(
  tokenId: string,
  keyHash: string,
): Promise<{ id: string; pseudonym: string; pseudonymMasked: boolean } | null> {
  const last = await db.passage.findFirst({
    where: { tokenId, disputed: false },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    select: { receiver: { select: { id: true, pseudonym: true, pseudonymMasked: true, browserToken: true, userId: true } } },
  });
  const h = last?.receiver;
  if (!h || h.browserToken !== keyHash || h.userId !== null || h.pseudonym == null) return null;
  return { id: h.id, pseudonym: h.pseudonym, pseudonymMasked: h.pseudonymMasked };
}

export async function attachHolder(userId: string, holderId: string, keyHash: string): Promise<boolean> {
  return (await attachWhere(userId, { id: holderId, browserToken: keyHash, userId: null })) > 0;
}
