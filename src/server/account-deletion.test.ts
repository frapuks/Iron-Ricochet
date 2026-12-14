import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";
import { deleteAccount, deleteAccountWithPassword, eraseAccountInTx } from "./account-deletion";
import { hashPassword } from "./password";
import { getTokenView } from "./token-view";
import { getViewer } from "./viewer";

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("deleteAccount", () => {
  const salt = Math.random().toString(36).slice(2, 10);
  const batchIds: string[] = [];
  const userIds: string[] = [];
  const holderIds: string[] = [];

  async function fixture(tag: string, role: "USER" | "ADMIN" = "USER") {
    const batch = await db.batch.create({ data: { name: `del-${tag}-${salt}`, quantity: 0 } });
    batchIds.push(batch.id);
    const code = generateTokenCode();
    const token = await db.token.create({ data: { code, batchId: batch.id } });
    const user = await db.user.create({
      data: { email: `${tag}-${salt}@test.local`, passwordHash: "x", pseudonym: "Ursule", role },
    });
    userIds.push(user.id);
    const hash = `del-hash-${tag}-${salt}`;
    const mk = async (data: { pseudonym: string; userId?: string; browserToken?: string }) => {
      const h = await db.holder.create({ data });
      holderIds.push(h.id);
      return h;
    };
    const a = await mk({ pseudonym: "A" });
    const u = await mk({ pseudonym: "Ursule", userId: user.id, browserToken: hash });
    const b = await mk({ pseudonym: "B" });
    const base = { tokenId: token.id, lat: 45, lng: 4, locationPrecision: "CITY" as const, locationLabel: "Lyon" };
    await db.passage.create({ data: { ...base, receiverId: a.id, type: "ORIGIN", date: new Date("2026-01-01") } });
    const p2 = await db.passage.create({
      data: { ...base, giverId: a.id, receiverId: u.id, type: "GOOD_DEED", date: new Date("2026-02-01") },
    });
    const p3 = await db.passage.create({
      data: { ...base, giverId: u.id, receiverId: b.id, type: "GOOD_DEED", date: new Date("2026-03-01") },
    });
    const mkStory = (passageId: string, authorId: string, authorRole: "RECEIVER" | "GIVER", text: string) =>
      db.story.create({ data: { passageId, authorId, authorRole, text, language: "fr" } });
    const sRecit = await mkStory(p2.id, u.id, "RECEIVER", "U récit");
    await mkStory(p3.id, u.id, "GIVER", "U mot");
    await mkStory(p3.id, b.id, "RECEIVER", "B récit");
    await db.storyVersion.create({ data: { storyId: sRecit.id, text: "U récit v0", photoUrls: [] } });
    await db.tokenSubscription.create({ data: { userId: user.id, tokenId: token.id, unsubscribeKey: `unsub-${tag}-${salt}` } });
    await db.pushSubscription.create({
      data: { userId: user.id, endpoint: `https://push.test/${tag}-${salt}`, p256dh: "k", auth: "a" },
    });
    await db.notification.create({
      data: { userId: user.id, type: "NEW_PASSAGE", targetType: "token", targetId: token.id },
    });
    await db.session.create({
      data: { userId: user.id, tokenHash: `del-sess-${tag}-${salt}`, expiresAt: new Date(Date.now() + 1e7) },
    });
    await db.emailToken.create({
      data: { userId: user.id, type: "VERIFY_EMAIL", tokenHash: `del-et-${tag}-${salt}`, expiresAt: new Date(Date.now() + 1e7) },
    });
    await db.tokenLastSeen.create({ data: { userId: user.id, tokenId: token.id, seenAt: new Date() } });
    return { userId: user.id, holderId: u.id, tokenId: token.id, code, hash, p3: p3.id };
  }

  afterAll(async () => {
    await db.story.deleteMany({ where: { passage: { token: { batchId: { in: batchIds } } } } });
    await db.tokenSubscription.deleteMany({ where: { token: { batchId: { in: batchIds } } } });
    await db.tokenLastSeen.deleteMany({ where: { token: { batchId: { in: batchIds } } } });
    await db.passage.deleteMany({ where: { token: { batchId: { in: batchIds } } } });
    await db.token.deleteMany({ where: { batchId: { in: batchIds } } });
    await db.batch.deleteMany({ where: { id: { in: batchIds } } });
    await db.holder.deleteMany({ where: { id: { in: holderIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
  });

  async function relatedCounts(userId: string) {
    const where = { userId };
    const counts = await Promise.all([
      db.tokenSubscription.count({ where }),
      db.pushSubscription.count({ where }),
      db.notification.count({ where }),
      db.session.count({ where }),
      db.emailToken.count({ where }),
      db.tokenLastSeen.count({ where }),
    ]);
    return counts;
  }

  it("erase: removes the account and its stories, keeps the passages under an anonymous holder", async () => {
    const f = await fixture("erase");
    expect(await relatedCounts(f.userId)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(await deleteAccount(f.userId, "erase")).toEqual({ ok: true });

    expect(await db.user.count({ where: { id: f.userId } })).toBe(0);
    expect(await relatedCounts(f.userId)).toEqual([0, 0, 0, 0, 0, 0]);
    const texts = (await db.story.findMany({ where: { passage: { tokenId: f.tokenId } } })).map((s) => s.text);
    expect(texts).toEqual(["B récit"]);
    expect(await db.storyVersion.count({ where: { text: "U récit v0" } })).toBe(0);
    expect(await db.passage.count({ where: { tokenId: f.tokenId } })).toBe(3);
    expect((await db.passage.findUniqueOrThrow({ where: { id: f.p3 } })).giverId).toBe(f.holderId);
    expect(await db.holder.findUniqueOrThrow({ where: { id: f.holderId } })).toMatchObject({
      userId: null,
      pseudonym: null,
      browserToken: null,
    });
    const view = await getTokenView(f.code);
    expect(view!.passages[1].receiverName).toBeNull();
  });

  it("keepAnonymous: keeps both stories with the same author, anonymised", async () => {
    const f = await fixture("keep");
    expect(await deleteAccount(f.userId, "keepAnonymous")).toEqual({ ok: true });
    const stories = await db.story.findMany({ where: { passage: { tokenId: f.tokenId } }, orderBy: { text: "asc" } });
    expect(stories.map((s) => s.text)).toEqual(["B récit", "U mot", "U récit"]);
    expect(stories.filter((s) => s.text.startsWith("U")).every((s) => s.authorId === f.holderId)).toBe(true);
    expect(await db.holder.findUniqueOrThrow({ where: { id: f.holderId } })).toMatchObject({
      userId: null,
      pseudonym: null,
      browserToken: null,
    });
    expect(await db.user.count({ where: { id: f.userId } })).toBe(0);
  });

  it("forgets the browser: the old key is no longer current or former holder", async () => {
    const f = await fixture("viewer");
    const before = await getViewer(f.tokenId, { keyHash: f.hash, user: null });
    expect(before.receivedPassageIds).toHaveLength(1);
    await deleteAccount(f.userId, "keepAnonymous");
    const after = await getViewer(f.tokenId, { keyHash: f.hash, user: null });
    expect(after.isCurrentHolder).toBe(false);
    expect(after.isFormerHolder).toBe(false);
    expect(after.receivedPassageIds).toEqual([]);
  });

  it("says throttled, not wrong password, once the account's login limit is reached", async () => {
    const f = await fixture("thr");
    const user = await db.user.update({ where: { id: f.userId }, data: { passwordHash: await hashPassword("right password 1") } });
    const now = new Date();
    await db.authEvent.createMany({ data: Array.from({ length: 30 }, () => ({ key: `login:e:${user.email}`, createdAt: now })) });
    expect(await deleteAccountWithPassword(f.userId, "right password 1", "erase")).toEqual({ ok: false, reason: "throttled" });
    expect(await db.user.count({ where: { id: f.userId } })).toBe(1);
    await db.authEvent.deleteMany({ where: { key: `login:e:${user.email}` } });
  });

  it("refuses to delete an admin and changes nothing", async () => {
    const f = await fixture("admin", "ADMIN");
    expect(await deleteAccount(f.userId, "erase")).toEqual({ ok: false, reason: "admin" });
    expect(await db.user.count({ where: { id: f.userId } })).toBe(1);
    expect(await relatedCounts(f.userId)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(await db.story.count({ where: { passage: { tokenId: f.tokenId } } })).toBe(3);
    expect((await db.holder.findUniqueOrThrow({ where: { id: f.holderId } })).pseudonym).toBe("Ursule");
  });

  it("eraseAccountInTx is undone when its caller's transaction fails", async () => {
    const f = await fixture("tx");
    await expect(
      db.$transaction(async (tx) => {
        await eraseAccountInTx(tx, f.userId, "erase");
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    expect(await db.user.count({ where: { id: f.userId } })).toBe(1);
    expect(await db.story.count({ where: { passage: { tokenId: f.tokenId } } })).toBe(3);
    expect((await db.holder.findUniqueOrThrow({ where: { id: f.holderId } })).pseudonym).toBe("Ursule");
  });
});
