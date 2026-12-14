import "dotenv/config";
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { ANTI_ABUSE_RETENTION_MS, purgeExpiredData } from "./purge";

describe.skipIf(!process.env.DATABASE_URL)("purgeExpiredData", () => {
  const salt = randomBytes(4).toString("hex");
  const now = new Date("2026-12-14T04:30:00Z");
  const ago = (ms: number) => new Date(now.getTime() - ms);
  // Counter tests use the real clock: parallel tests prune counters relative to it, and a purge at a
  // far-away date would wipe their rows. The recent rows keep a 10 minute margin.
  const realNow = new Date();
  const realAgo = (ms: number) => new Date(realNow.getTime() - ms);
  const hour = 3_600_000;
  const day = 24 * hour;
  let userId: string;

  const emailToken = (name: string, expiresAt: Date, usedAt: Date | null) =>
    db.emailToken.create({
      data: { userId, type: "RESET_PASSWORD", tokenHash: `${salt}-${name}`, expiresAt, usedAt },
    });
  const session = (name: string, expiresAt: Date) =>
    db.session.create({ data: { userId, tokenHash: `${salt}-${name}`, expiresAt } });
  const notification = (createdAt: Date) =>
    db.notification.create({
      data: { userId, type: "NEW_PASSAGE", targetType: "token", targetId: salt, createdAt },
    });

  beforeAll(async () => {
    const user = await db.user.create({
      data: { email: `purge-${salt}@test.invalid`, passwordHash: "x", pseudonym: `purge-${salt}` },
    });
    userId = user.id;
    const future = new Date(now.getTime() + day);
    await emailToken("used-old", future, ago(2 * day));
    await emailToken("expired", ago(hour), null);
    await emailToken("used-recent", future, ago(hour));
    await emailToken("valid", future, null);
    await session("expired", ago(hour));
    await session("valid", future);
    await notification(ago(366 * day));
    await notification(ago(364 * day));
    await db.tokenLookupFailure.createMany({
      data: [
        { deviceId: `${salt}-old`, createdAt: realAgo(ANTI_ABUSE_RETENTION_MS + hour) },
        { deviceId: `${salt}-recent`, createdAt: realAgo(ANTI_ABUSE_RETENTION_MS - 10 * 60_000) },
      ],
    });
    await db.authEvent.createMany({
      data: [
        { key: `${salt}-old`, createdAt: realAgo(ANTI_ABUSE_RETENTION_MS + hour) },
        { key: `${salt}-recent`, createdAt: realAgo(ANTI_ABUSE_RETENTION_MS - 10 * 60_000) },
      ],
    });
  });

  afterAll(async () => {
    await db.tokenLookupFailure.deleteMany({ where: { deviceId: { startsWith: salt } } });
    await db.authEvent.deleteMany({ where: { key: { startsWith: salt } } });
    await db.user.delete({ where: { id: userId } });
  });

  it("removes spent and expired rows and keeps the others", async () => {
    const result = await purgeExpiredData(now);
    expect(result.emailTokens).toBeGreaterThanOrEqual(2);
    expect(result.sessions).toBeGreaterThanOrEqual(1);
    expect(result.notifications).toBeGreaterThanOrEqual(1);

    const tokens = await db.emailToken.findMany({ where: { userId } });
    expect(tokens.map((t) => t.tokenHash.slice(salt.length + 1)).sort()).toEqual(["used-recent", "valid"]);
    const sessions = await db.session.findMany({ where: { userId } });
    expect(sessions.map((s) => s.tokenHash.slice(salt.length + 1))).toEqual(["valid"]);
    const notifications = await db.notification.findMany({ where: { userId } });
    expect(notifications).toHaveLength(1);
    expect(notifications[0].createdAt.getTime()).toBe(ago(364 * day).getTime());
  });

  it("drops anti-abuse counters older than their longest window", async () => {
    await purgeExpiredData(realNow);
    const failures = await db.tokenLookupFailure.findMany({ where: { deviceId: { startsWith: salt } } });
    expect(failures.map((f) => f.deviceId)).toEqual([`${salt}-recent`]);
    const events = await db.authEvent.findMany({ where: { key: { startsWith: salt } } });
    expect(events.map((e) => e.key)).toEqual([`${salt}-recent`]);
  });
});
