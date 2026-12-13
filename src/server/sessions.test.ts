import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { hashSessionToken } from "@/lib/session-cookie";
import {
  SESSION_SLIDE_AFTER_MS,
  SESSION_TTL_MS,
  createSession,
  deleteSession,
  deleteUserSessions,
  findSessionUser,
} from "./sessions";

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("sessions", () => {
  const salt = Math.random().toString(36).slice(2, 10);
  const userIds: string[] = [];

  async function mkUser() {
    const u = await db.user.create({
      data: { email: `sess-${salt}-${userIds.length}@test.local`, passwordHash: "x", pseudonym: "Sess" },
    });
    userIds.push(u.id);
    return u;
  }

  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("creates a session that finds its user, storing only the hash", async () => {
    const u = await mkUser();
    const raw = await createSession(u.id);
    const found = await findSessionUser(raw);
    expect(found).toMatchObject({
      id: u.id,
      email: u.email,
      pseudonym: "Sess",
      role: "USER",
      locale: "fr",
      emailVerified: false,
    });
    const row = await db.session.findUniqueOrThrow({ where: { id: found!.sessionId } });
    expect(row.tokenHash).not.toBe(raw);
    expect(row.tokenHash).toBe(await hashSessionToken(raw));
  });

  it("returns null for unknown and malformed tokens", async () => {
    expect(await findSessionUser("a".repeat(43))).toBeNull();
    expect(await findSessionUser("nope")).toBeNull();
  });

  it("returns null once expired", async () => {
    const u = await mkUser();
    const raw = await createSession(u.id);
    const row = await db.session.findUniqueOrThrow({ where: { tokenHash: await hashSessionToken(raw) } });
    expect(await findSessionUser(raw, new Date(row.expiresAt.getTime() + 1))).toBeNull();
  });

  it("slides the expiry only when lastSeenAt is over 24 h old", async () => {
    const u = await mkUser();
    const raw = await createSession(u.id);
    const where = { tokenHash: await hashSessionToken(raw) };
    const now = new Date();

    const old = new Date(now.getTime() - 25 * 3_600_000);
    await db.session.update({ where, data: { lastSeenAt: old } });
    await findSessionUser(raw, now);
    const slid = await db.session.findUniqueOrThrow({ where });
    expect(slid.expiresAt.getTime()).toBe(now.getTime() + SESSION_TTL_MS);
    expect(slid.lastSeenAt.getTime()).toBe(now.getTime());

    const recent = new Date(now.getTime() - 3_600_000);
    await db.session.update({ where, data: { lastSeenAt: recent } });
    await findSessionUser(raw, now);
    const same = await db.session.findUniqueOrThrow({ where });
    expect(same.lastSeenAt.getTime()).toBe(recent.getTime());
    expect(SESSION_SLIDE_AFTER_MS).toBe(86_400_000);
  });

  it("deletes one session, or all but one", async () => {
    const u = await mkUser();
    const a = await createSession(u.id);
    const b = await createSession(u.id);
    const c = await createSession(u.id);
    const keep = (await findSessionUser(b))!;
    await deleteSession(a);
    expect(await findSessionUser(a)).toBeNull();
    await deleteUserSessions(u.id, keep.sessionId);
    expect(await findSessionUser(c)).toBeNull();
    expect(await findSessionUser(b)).not.toBeNull();
    expect(await db.session.count({ where: { userId: u.id } })).toBe(1);
  });
});
