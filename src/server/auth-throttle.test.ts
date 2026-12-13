import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  AUTH_WINDOW_MS,
  MAIL_WINDOW_MS,
  clearAuthEvents,
  isThrottled,
  recordAuthEvent,
} from "./auth-throttle";

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("auth throttle", () => {
  const prefix = `test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  afterAll(async () => {
    await db.authEvent.deleteMany({ where: { key: { startsWith: prefix } } });
  });

  it("throttles at the limit and releases after the window", async () => {
    const key = `${prefix}:a`;
    const now = new Date();
    for (let i = 0; i < 10; i++) await recordAuthEvent([key], now);
    const rule = { key, limit: 10, windowMs: AUTH_WINDOW_MS };
    expect(await isThrottled([rule], now)).toBe(true);
    expect(await isThrottled([{ ...rule, limit: 11 }], now)).toBe(false);
    expect(await isThrottled([rule], new Date(now.getTime() + AUTH_WINDOW_MS + 1))).toBe(false);
  });

  it("purges rows older than one hour for every key", async () => {
    const old = `${prefix}:old`;
    const now = new Date();
    await db.authEvent.create({
      data: { key: old, createdAt: new Date(now.getTime() - MAIL_WINDOW_MS - 1000) },
    });
    await recordAuthEvent([`${prefix}:x`, `${prefix}:y`], now);
    expect(await db.authEvent.count({ where: { key: old } })).toBe(0);
    expect(await db.authEvent.count({ where: { key: { in: [`${prefix}:x`, `${prefix}:y`] } } })).toBe(2);
  });

  it("clears events", async () => {
    const key = `${prefix}:c`;
    await recordAuthEvent([key, key]);
    await clearAuthEvents([key]);
    expect(await isThrottled([{ key, limit: 1, windowMs: AUTH_WINDOW_MS }])).toBe(false);
  });
});
