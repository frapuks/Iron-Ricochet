import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  LOOKUP_LIMIT,
  LOOKUP_WINDOW_MS,
  getLookupBlock,
  recordLookupFailure,
} from "./lookup-limit";

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("lookup rate limit", () => {
  const prefix = `test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let counter = 0;
  const newDevice = () => `${prefix}-${counter++}`;

  afterAll(async () => {
    await db.tokenLookupFailure.deleteMany({ where: { deviceId: { startsWith: prefix } } });
  });

  it("does not block after 9 failures", async () => {
    const device = newDevice();
    const now = new Date();
    for (let i = 0; i < LOOKUP_LIMIT - 1; i++) await recordLookupFailure(device, now);
    expect(await getLookupBlock(device, now)).toEqual({ blocked: false });
  });

  it("blocks after 10 failures until the oldest failure + 1 hour", async () => {
    const device = newDevice();
    const start = new Date(Date.now() - 5 * 60_000); // near real time: the purge is global
    for (let i = 0; i < LOOKUP_LIMIT; i++) {
      await recordLookupFailure(device, new Date(start.getTime() + i * 60_000));
    }
    const now = new Date(start.getTime() + 10 * 60_000);
    const block = await getLookupBlock(device, now);
    expect(block).toEqual({ blocked: true, until: new Date(start.getTime() + LOOKUP_WINDOW_MS) });
  });

  it("unblocks when the window slides past the oldest failure", async () => {
    const device = newDevice();
    const start = new Date(Date.now() - 5 * 60_000); // near real time: the purge is global
    for (let i = 0; i < LOOKUP_LIMIT; i++) {
      await recordLookupFailure(device, new Date(start.getTime() + i * 60_000));
    }
    const later = new Date(start.getTime() + LOOKUP_WINDOW_MS + 1000);
    expect(await getLookupBlock(device, later)).toEqual({ blocked: false });
  });

  it("ignores failures older than one hour and purges them on record", async () => {
    const device = newDevice();
    const now = new Date();
    const old = new Date(now.getTime() - LOOKUP_WINDOW_MS - 60_000);
    for (let i = 0; i < LOOKUP_LIMIT; i++) await recordLookupFailure(device, old);
    expect(await getLookupBlock(device, now)).toEqual({ blocked: false });

    await recordLookupFailure(device, now);
    const rows = await db.tokenLookupFailure.findMany({ where: { deviceId: device } });
    expect(rows).toHaveLength(1);
  });

  it("purges expired rows of other devices and keeps rows inside the window", async () => {
    const stale = newDevice();
    const fresh = newDevice();
    const recorder = newDevice();
    const now = new Date();
    await recordLookupFailure(stale, new Date(now.getTime() - LOOKUP_WINDOW_MS - 60_000));
    await recordLookupFailure(fresh, new Date(now.getTime() - LOOKUP_WINDOW_MS + 60_000));
    await recordLookupFailure(recorder, now);
    expect(await db.tokenLookupFailure.count({ where: { deviceId: stale } })).toBe(0);
    expect(await db.tokenLookupFailure.count({ where: { deviceId: fresh } })).toBe(1);
    expect(await db.tokenLookupFailure.count({ where: { deviceId: recorder } })).toBe(1);
  });

  it("keeps devices independent", async () => {
    const a = newDevice();
    const b = newDevice();
    const now = new Date();
    for (let i = 0; i < LOOKUP_LIMIT; i++) await recordLookupFailure(a, now);
    expect((await getLookupBlock(a, now)).blocked).toBe(true);
    expect(await getLookupBlock(b, now)).toEqual({ blocked: false });
  });
});
