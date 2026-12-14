import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { MAX_PUSH_DEVICES, removePushDevice, savePushDevice } from "./push-devices";

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("push devices", () => {
  const salt = Math.random().toString(36).slice(2, 10);
  const userIds: string[] = [];
  const keys = { p256dh: "p", auth: "a" };
  const ep = (n: string) => `https://push.example.test/${salt}/${n}`;

  async function mkUser(tag: string) {
    const u = await db.user.create({ data: { email: `${tag}-${salt}@test.local`, passwordHash: "x", pseudonym: tag } });
    userIds.push(u.id);
    return u.id;
  }

  afterAll(async () => {
    await db.pushSubscription.deleteMany({ where: { endpoint: { contains: salt } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("moves an endpoint to the latest account that saves it", async () => {
    const u = await mkUser("pu");
    const v = await mkUser("pv");
    await savePushDevice(u, { endpoint: ep("shared"), keys });
    await savePushDevice(v, { endpoint: ep("shared"), keys: { p256dh: "p2", auth: "a2" } });
    const rows = await db.pushSubscription.findMany({ where: { endpoint: ep("shared") } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ userId: v, p256dh: "p2", auth: "a2" });
  });

  it("keeps only the 10 newest devices of an account", async () => {
    const u = await mkUser("pm");
    for (let i = 0; i < MAX_PUSH_DEVICES + 1; i++) {
      await savePushDevice(u, { endpoint: ep(`many-${i}`), keys }, new Date(Date.UTC(2026, 11, 14, 10, i)));
    }
    const rows = await db.pushSubscription.findMany({ where: { userId: u } });
    expect(rows).toHaveLength(MAX_PUSH_DEVICES);
    expect(rows.map((r) => r.endpoint)).not.toContain(ep("many-0"));
    expect(rows.map((r) => r.endpoint)).toContain(ep("many-10"));
  });

  it("removes only the caller's device", async () => {
    const u = await mkUser("pr");
    const v = await mkUser("prv");
    await savePushDevice(u, { endpoint: ep("mine"), keys });
    await removePushDevice(v, ep("mine"));
    expect(await db.pushSubscription.count({ where: { endpoint: ep("mine") } })).toBe(1);
    await removePushDevice(u, ep("mine"));
    expect(await db.pushSubscription.count({ where: { endpoint: ep("mine") } })).toBe(0);
  });
});
