import { cache } from "react";
import { cookies } from "next/headers";
import { shouldUseSecureCookie } from "@/lib/device-cookie";
import { SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/session-cookie";
import { createSession, deleteSession, findSessionUser, type SessionUser } from "./sessions";

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? findSessionUser(token) : null;
});

/** Server actions only (sets a cookie). Replaces any session the browser already had. */
export async function startSession(userId: string): Promise<void> {
  const jar = await cookies();
  const previous = jar.get(SESSION_COOKIE)?.value;
  if (previous) await deleteSession(previous);
  const token = await createSession(userId);
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(process.env),
    maxAge: SESSION_MAX_AGE,
    path: "/",
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await deleteSession(token);
  jar.delete(SESSION_COOKIE);
}
