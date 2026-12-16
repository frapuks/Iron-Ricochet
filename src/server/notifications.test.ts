import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";
import {
  createNotifications,
  hasUnreadNotifications,
  listNotifications,
  markAllNotificationsRead,
  notificationHref,
  openNotification,
} from "./notifications";

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("notifications store", () => {
  const salt = Math.random().toString(36).slice(2, 10);
  const code = generateTokenCode();
  let batchId = "";
  let tokenId = "";
  let uId = "";
  let vId = "";
  const holderIds: string[] = [];
  const p: Record<"p1" | "p2" | "p3", string> = { p1: "", p2: "", p3: "" };

  async function mkPassage(key: "p1" | "p2" | "p3", opts: { giverId?: string; disputed?: boolean; city: string; date: string }) {
    const receiver = await db.holder.create({ data: { pseudonym: `R-${key}-${salt}` } });
    holderIds.push(receiver.id);
    p[key] = (
      await db.passage.create({
        data: {
          tokenId,
          receiverId: receiver.id,
          giverId: opts.giverId,
          type: "GOOD_DEED",
          date: new Date(opts.date),
          lat: 45,
          lng: 4,
          locationPrecision: "CITY",
          locationLabel: opts.city,
          disputed: opts.disputed ?? false,
        },
      })
    ).id;
  }

  beforeAll(async () => {
    batchId = (await db.batch.create({ data: { name: `notifications-${salt}`, quantity: 0 } })).id;
    tokenId = (await db.token.create({ data: { code, batchId } })).id;
    uId = (await db.user.create({ data: { email: `u-${salt}@test.local`, passwordHash: "x", pseudonym: "U" } })).id;
    vId = (await db.user.create({ data: { email: `v-${salt}@test.local`, passwordHash: "x", pseudonym: "V" } })).id;
    const max = await db.holder.create({ data: { pseudonym: "Max", pseudonymMasked: true } });
    holderIds.push(max.id);
    await mkPassage("p1", { city: "Lyon", date: "2026-01-01" });
    await mkPassage("p2", { city: "Nantes", date: "2026-02-01", giverId: max.id });
    await mkPassage("p3", { city: "Brest", date: "2026-03-01", disputed: true });
  });

  afterAll(async () => {
    await db.notification.deleteMany({ where: { userId: { in: [uId, vId] } } });
    await db.passage.deleteMany({ where: { tokenId } });
    await db.token.deleteMany({ where: { batchId } });
    await db.batch.delete({ where: { id: batchId } });
    await db.holder.deleteMany({ where: { id: { in: holderIds } } });
    await db.user.deleteMany({ where: { id: { in: [uId, vId] } } });
  });

  it("lists newest first, resolves live data, skips gone targets and never leaks a masked name", async () => {
    const t0 = new Date("2026-04-01T10:00:00Z");
    await db.notification.createMany({
      data: [
        { userId: uId, type: "REPORT_RESOLVED", targetType: "report", targetId: `gone-${salt}`, createdAt: new Date(t0.getTime() + 3000) },
        { userId: uId, type: "GIVER_VERSION", targetType: "passage", targetId: p.p2, createdAt: new Date(t0.getTime() + 2000) },
        { userId: uId, type: "NEW_PASSAGE", targetType: "passage", targetId: p.p3, createdAt: new Date(t0.getTime() + 1000) },
        { userId: uId, type: "STORY_HIDDEN", targetType: "passage", targetId: p.p1, createdAt: t0 },
      ],
    });
    const items = await listNotifications(uId);
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({ kind: "giverVersion", code, giverName: { masked: true }, read: false });
    expect(items[1]).toMatchObject({ kind: "newPassage", code, city: null });
    expect(items[2]).toMatchObject({ kind: "storyHidden", code });
    expect(JSON.stringify(items)).not.toContain("Max");
    expect(notificationHref(items[0])).toBe(`/j/${code}`);
    expect(notificationHref(items[2])).toBe(`/j/${code}`);
    expect(notificationHref({ id: "x", read: false, createdAt: new Date(), kind: "reportResolved" })).toBe("/notifications");
  });

  it("shows the city of a passage that is not disputed", async () => {
    await db.notification.create({ data: { userId: vId, type: "NEW_PASSAGE", targetType: "passage", targetId: p.p1 } });
    const items = await listNotifications(vId);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: "newPassage", city: "Lyon" });
  });

  it("drops duplicates in memory and in the same call", async () => {
    const row = { userId: vId, type: "GIVER_VERSION" as const, targetType: "passage" as const, targetId: p.p1 };
    await createNotifications(db, [row, row]);
    expect(await db.notification.count({ where: { userId: vId, type: "GIVER_VERSION", targetId: p.p1 } })).toBe(1);
    await createNotifications(db, []);
  });

  it("opens only one's own row, marks it read and returns its link", async () => {
    const row = await db.notification.findFirstOrThrow({ where: { userId: uId, type: "NEW_PASSAGE" } });
    expect(await openNotification(vId, row.id)).toBe("/notifications");
    expect((await db.notification.findUniqueOrThrow({ where: { id: row.id } })).read).toBe(false);
    expect(await openNotification(uId, "unknown")).toBe("/notifications");
    expect(await openNotification(uId, row.id)).toBe(`/j/${code}`);
    expect((await db.notification.findUniqueOrThrow({ where: { id: row.id } })).read).toBe(true);
  });

  it("still answers when the row is purged between reading and marking it", async () => {
    const row = await db.notification.create({
      data: { userId: uId, type: "NEW_PASSAGE", targetType: "passage", targetId: p.p1 },
    });
    // The 04:30 purge or an account cascade deletes the row right after openNotification read it.
    const findFirst = db.notification.findFirst.bind(db.notification);
    const readThenPurge = async (args: Parameters<typeof findFirst>[0]) => {
      const found = await findFirst(args);
      await db.notification.delete({ where: { id: row.id } });
      return found;
    };
    // The spy only needs the awaited value, not Prisma's chainable promise type.
    const spy = vi.spyOn(db.notification, "findFirst").mockImplementationOnce(readThenPurge as never);
    try {
      await expect(openNotification(uId, row.id)).resolves.toBe(`/j/${code}`);
    } finally {
      spy.mockRestore();
    }
  });

  it("tracks unread and marks all read", async () => {
    expect(await hasUnreadNotifications(uId)).toBe(true);
    await markAllNotificationsRead(uId);
    expect(await hasUnreadNotifications(uId)).toBe(false);
    expect(await hasUnreadNotifications(vId)).toBe(true);
  });
});
