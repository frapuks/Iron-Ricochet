import { db } from "@/lib/db";
import { generateSessionToken, hashSessionToken, isValidSessionToken } from "@/lib/session-cookie";

export type SessionUser = {
  id: string;
  sessionId: string;
  email: string;
  pseudonym: string;
  pseudonymMasked: boolean;
  role: "USER" | "ADMIN";
  locale: "fr" | "en";
  emailVerified: boolean;
  /** Off: no push and no email at all (the global switch of « Mon compte »). */
  alertsEnabled: boolean;
};

export const SESSION_TTL_MS = 90 * 86_400_000;
export const SESSION_SLIDE_AFTER_MS = 86_400_000;

/** Returns the raw token (for the cookie); only its hash is stored. */
export async function createSession(userId: string, now: Date = new Date()): Promise<string> {
  const token = generateSessionToken();
  await db.session.create({
    data: {
      userId,
      tokenHash: await hashSessionToken(token),
      createdAt: now,
      lastSeenAt: now,
      expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
    },
  });
  return token;
}

export async function findSessionUser(
  rawToken: string,
  now: Date = new Date(),
): Promise<SessionUser | null> {
  if (!isValidSessionToken(rawToken)) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: await hashSessionToken(rawToken) },
    include: { user: true },
  });
  if (!session || session.expiresAt.getTime() < now.getTime()) return null;
  const { user } = session;
  if (user.deletedAt) return null;

  if (now.getTime() - session.lastSeenAt.getTime() > SESSION_SLIDE_AFTER_MS) {
    await db.session.update({
      where: { id: session.id },
      data: { lastSeenAt: now, expiresAt: new Date(now.getTime() + SESSION_TTL_MS) },
    });
  }
  return {
    id: user.id,
    sessionId: session.id,
    email: user.email,
    pseudonym: user.pseudonym,
    pseudonymMasked: user.pseudonymMasked,
    role: user.role,
    locale: user.locale,
    emailVerified: user.emailVerified,
    alertsEnabled: user.alertsEnabled,
  };
}

export async function deleteSession(rawToken: string): Promise<void> {
  if (!isValidSessionToken(rawToken)) return;
  await db.session.deleteMany({ where: { tokenHash: await hashSessionToken(rawToken) } });
}

export async function deleteUserSessions(userId: string, exceptSessionId?: string): Promise<void> {
  await db.session.deleteMany({
    where: { userId, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
  });
}
