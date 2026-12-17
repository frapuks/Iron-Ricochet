import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";
import type { ClaimInput } from "@/lib/story-input";
import { getTokenView } from "./token-view";
import { getViewer } from "./viewer";
import { addGiverStory, claimToken } from "./claim";

const run = Boolean(process.env.DATABASE_URL);
const NOW = new Date("2026-06-15T10:00:00Z");

const input = (over: Partial<ClaimInput> = {}): ClaimInput => ({
  pseudonym: "Alice",
  text: "Une belle histoire",
  date: "2026-06-10",
  precision: "EXACT",
  lat: 48.85,
  lng: 2.35,
  locationLabel: "Paris",
  consent: false,
  ageConfirmed: true,
  ...over,
});

describe.skipIf(!run)("claimToken / addGiverStory", () => {
  const salt = Math.random().toString(36).slice(2, 10);
  const key = (c: string) => c.repeat(64);
  const hA = key("a");
  const hB = key("b");
  const hC = key("c");
  let batchId = "";
  const tokenIds: string[] = [];
  const userIds: string[] = [];

  async function mkUser(n: string, pseudonym: string) {
    const u = await db.user.create({
      data: { email: `claim-${salt}-${n}@test.local`, passwordHash: "x", pseudonym },
    });
    userIds.push(u.id);
    return u;
  }

  async function newToken() {
    const code = generateTokenCode();
    const t = await db.token.create({ data: { code, batchId } });
    tokenIds.push(t.id);
    return { id: t.id, code };
  }
  const passagesOf = (tokenId: string) =>
    db.passage.findMany({
      where: { tokenId },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      include: { receiver: true, stories: true },
    });

  beforeAll(async () => {
    batchId = (await db.batch.create({ data: { name: `claim-${salt}`, quantity: 5 } })).id;
  });

  // The shared keys would otherwise hit the per-device daily limit: age earlier passages out of the window.
  beforeEach(async () => {
    await db.$executeRaw`UPDATE passages SET created_at = created_at - interval '2 days' WHERE token_id = ANY(${tokenIds}) AND created_at > now() - interval '1 day'`;
  });

  afterAll(async () => {
    const passages = await db.passage.findMany({
      where: { tokenId: { in: tokenIds } },
      select: { id: true, receiverId: true },
    });
    const holderIds = passages.map((p) => p.receiverId);
    await db.story.deleteMany({ where: { passageId: { in: passages.map((p) => p.id) } } });
    await db.passage.deleteMany({ where: { tokenId: { in: tokenIds } } });
    await db.holder.deleteMany({ where: { id: { in: holderIds } } });
    await db.holder.deleteMany({ where: { userId: { in: userIds } } });
    await db.token.deleteMany({ where: { id: { in: tokenIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.batch.delete({ where: { id: batchId } });
  });

  it("asks a visitor to tick the age box, but not an account (confirmed at signup)", async () => {
    const t = await newToken();
    expect(await claimToken(t.code, input({ ageConfirmed: false }), { keyHash: hA, userId: null }, "fr", NOW)).toEqual({
      ok: false,
      reason: "ageRequired",
    });
    expect(await passagesOf(t.id)).toHaveLength(0);
    const u = await mkUser("age", "Majeur");
    expect(await claimToken(t.code, input({ ageConfirmed: false }), { keyHash: hA, userId: u.id }, "fr", NOW)).toMatchObject({ ok: true });
  });

  it("creates a masked holder when the account's pseudonym is masked", async () => {
    const u = await mkUser("mask", "LeRoiDesArnaques");
    await db.user.update({ where: { id: u.id }, data: { pseudonymMasked: true } });
    const t = await newToken();
    expect(await claimToken(t.code, input(), { keyHash: hA, userId: u.id }, "fr", NOW)).toMatchObject({ ok: true });
    const [p] = await passagesOf(t.id);
    expect(p.receiver.pseudonymMasked).toBe(true);
    const view = await getTokenView(t.code);
    expect(view!.passages[0].receiverName).toEqual({ masked: true });
    expect(JSON.stringify(view)).not.toContain("LeRoiDesArnaques");
  });

  it("first claim creates the origin", async () => {
    const t = await newToken();
    const r = await claimToken(t.code, input(), { keyHash: hA, userId: null }, "fr", NOW);
    const [p] = await passagesOf(t.id);
    // The created passage id: the fan-out plans the alerts from it.
    expect(r).toEqual({ ok: true, code: t.code, passageNumber: 1, passageId: p.id });
    expect(p.type).toBe("ORIGIN");
    expect(p.giverId).toBeNull();
    expect(p.stories[0].authorRole).toBe("ORIGIN");
    expect(p.receiver.browserToken).toBe(hA);
  });

  it("second claim by another key is a good deed from the first receiver", async () => {
    const t = await newToken();
    await claimToken(t.code, input(), { keyHash: hA, userId: null }, "fr", NOW);
    const r = await claimToken(t.code, input({ pseudonym: "Bob" }), { keyHash: hB, userId: null }, "en", NOW);
    expect(r).toEqual({ ok: true, code: t.code, passageNumber: 2, passageId: expect.any(String) });
    const ps = await passagesOf(t.id);
    expect(ps[1].type).toBe("GOOD_DEED");
    expect(ps[1].giverId).toBe(ps[0].receiverId);
    expect(ps[1].stories[0].authorRole).toBe("RECEIVER");
    expect(ps[1].stories[0].language).toBe("en");
  });

  it("accepts a non-canonical code and refuses unknown or malformed ones", async () => {
    const t = await newToken();
    const r = await claimToken(t.code.toLowerCase().replaceAll("-", ""), input(), { keyHash: hA, userId: null }, "fr", NOW);
    // The canonical code is returned: callers redirect to it, never to their own input.
    expect(r).toEqual({ ok: true, code: t.code, passageNumber: 1, passageId: expect.any(String) });
    expect(await claimToken(generateTokenCode(), input(), { keyHash: hA, userId: null }, "fr", NOW)).toEqual({
      ok: false,
      reason: "notFound",
    });
    expect(await claimToken("nope", input(), { keyHash: hA, userId: null }, "fr", NOW)).toEqual({
      ok: false,
      reason: "notFound",
    });
  });

  it("refuses the current holder and writes nothing", async () => {
    const t = await newToken();
    await claimToken(t.code, input(), { keyHash: hA, userId: null }, "fr", NOW);
    const r = await claimToken(t.code, input(), { keyHash: hA, userId: null }, "fr", NOW);
    expect(r).toEqual({ ok: false, reason: "currentHolder" });
    expect(await passagesOf(t.id)).toHaveLength(1);
  });

  it("lets a former holder claim again", async () => {
    const t = await newToken();
    await claimToken(t.code, input(), { keyHash: hA, userId: null }, "fr", NOW);
    await claimToken(t.code, input(), { keyHash: hB, userId: null }, "fr", NOW);
    const r = await claimToken(t.code, input(), { keyHash: hA, userId: null }, "fr", NOW);
    expect(r).toEqual({ ok: true, code: t.code, passageNumber: 3, passageId: expect.any(String) });
  });

  it("enforces the date rules server-side", async () => {
    const t = await newToken();
    expect(await claimToken(t.code, input({ date: "2026-06-16" }), { keyHash: hA, userId: null }, "fr", NOW)).toEqual({
      ok: false,
      reason: "dateInFuture",
    });
    await claimToken(t.code, input({ date: "2026-06-10" }), { keyHash: hA, userId: null }, "fr", NOW);
    expect(await claimToken(t.code, input({ date: "2026-06-09" }), { keyHash: hB, userId: null }, "fr", NOW)).toEqual({
      ok: false,
      reason: "dateBeforePrevious",
    });
    expect((await claimToken(t.code, input({ date: "2026-06-10" }), { keyHash: hB, userId: null }, "fr", NOW)).ok).toBe(true);
    expect(await passagesOf(t.id)).toHaveLength(2);
  });

  it("uses the Paris day for today", async () => {
    const t = await newToken();
    const late = new Date("2026-12-31T23:30:00Z");
    expect((await claimToken(t.code, input({ date: "2027-01-01" }), { keyHash: hA, userId: null }, "fr", late)).ok).toBe(true);
  });

  it("serializes concurrent claims and keeps the giver chain consistent", async () => {
    const t = await newToken();
    await claimToken(t.code, input(), { keyHash: hA, userId: null }, "fr", NOW);
    const [r1, r2] = await Promise.all([
      claimToken(t.code, input({ pseudonym: "Bob" }), { keyHash: hB, userId: null }, "fr", NOW),
      claimToken(t.code, input({ pseudonym: "Carla" }), { keyHash: hC, userId: null }, "fr", NOW),
    ]);
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    const ps = await db.passage.findMany({
      where: { tokenId: t.id },
      orderBy: { createdAt: "asc" },
    });
    expect(ps).toHaveLength(3);
    const givers = ps.map((p) => p.giverId);
    expect(givers[0]).toBeNull();
    expect(givers[1]).toBe(ps[0].receiverId);
    expect(givers[2]).toBe(ps[1].receiverId);
    expect(new Set(givers).size).toBe(3);
    expect(ps[1].createdAt.getTime()).toBeGreaterThan(ps[0].createdAt.getTime());
    expect(ps[2].createdAt.getTime()).toBeGreaterThan(ps[1].createdAt.getTime());
  });

  it("orders passages by the lock, not the wall clock", async () => {
    const t = await newToken();
    const holder = await db.holder.create({ data: { pseudonym: "Seed", browserToken: hA } });
    const future = new Date(Date.now() + 3_600_000);
    const seeded = await db.passage.create({
      data: {
        tokenId: t.id,
        receiverId: holder.id,
        type: "ORIGIN",
        date: new Date("2026-06-10T00:00:00.000Z"),
        lat: 48.85,
        lng: 2.35,
        locationPrecision: "CITY",
        locationLabel: "Paris",
        createdAt: future,
      },
    });
    const r = await claimToken(t.code, input({ date: "2026-06-10" }), { keyHash: hB, userId: null }, "fr", NOW);
    expect(r.ok).toBe(true);
    const latest = await db.passage.findFirstOrThrow({
      where: { tokenId: t.id, id: { not: seeded.id } },
    });
    expect(latest.giverId).toBe(holder.id);
    expect(latest.createdAt.getTime()).toBeGreaterThan(future.getTime());
    expect((await getViewer(t.id, { keyHash: hB, user: null })).isCurrentHolder).toBe(true);
  });

  describe("limits", () => {
    const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);
    async function seedPassages(tokenId: string, n: number, createdAt: Date, holderData: { browserToken?: string; userId?: string }) {
      for (let i = 0; i < n; i++) {
        const h = await db.holder.create({ data: { pseudonym: "Seed", ...holderData } });
        await db.passage.create({
          data: {
            tokenId,
            receiverId: h.id,
            type: "GOOD_DEED",
            date: new Date("2026-06-01T00:00:00.000Z"),
            lat: 48.85,
            lng: 2.35,
            locationPrecision: "CITY",
            locationLabel: "Paris",
            createdAt,
          },
        });
      }
    }

    it("refuses a token that already got 10 passages in the last hour", async () => {
      const t = await newToken();
      await seedPassages(t.id, 10, new Date(Date.now() - 59 * 60_000), { browserToken: "9".repeat(64) });
      const r = await claimToken(t.code, input(), { keyHash: "d".repeat(64), userId: null }, "fr", NOW);
      expect(r).toEqual({ ok: false, reason: "tooMany" });
      expect(await passagesOf(t.id)).toHaveLength(10);
    });

    it("accepts the same token when those 10 passages are older than an hour", async () => {
      const t = await newToken();
      await seedPassages(t.id, 10, new Date(Date.now() - 61 * 60_000), { browserToken: "9".repeat(64) });
      const r = await claimToken(t.code, input(), { keyHash: "d".repeat(64), userId: null }, "fr", NOW);
      expect(r.ok).toBe(true);
    });

    it("refuses a token with 30 passages in the last 24 hours", async () => {
      const t = await newToken();
      await seedPassages(t.id, 30, hoursAgo(5), { browserToken: "9".repeat(64) });
      const r = await claimToken(t.code, input(), { keyHash: "d".repeat(64), userId: null }, "fr", NOW);
      expect(r).toEqual({ ok: false, reason: "tooMany" });
    });

    it("refuses a browser key that received 5 passages in 24 hours, not another key", async () => {
      const K = "e".repeat(64);
      for (let i = 0; i < 5; i++) {
        const o = await newToken();
        await seedPassages(o.id, 1, hoursAgo(23), { browserToken: K });
      }
      const t = await newToken();
      expect(await claimToken(t.code, input(), { keyHash: K, userId: null }, "fr", NOW)).toEqual({ ok: false, reason: "tooMany" });
      expect(await passagesOf(t.id)).toHaveLength(0);
      expect((await claimToken(t.code, input(), { keyHash: "f".repeat(64), userId: null }, "fr", NOW)).ok).toBe(true);
    });

    it("counts an account's passages across other browser keys", async () => {
      const u = await mkUser("lim", "Limite");
      for (let i = 0; i < 5; i++) {
        const o = await newToken();
        await seedPassages(o.id, 1, hoursAgo(2), { browserToken: `${i}`.repeat(64), userId: u.id });
      }
      const t = await newToken();
      expect(await claimToken(t.code, input(), { keyHash: "1".repeat(63) + "a", userId: u.id }, "fr", NOW)).toEqual({
        ok: false,
        reason: "tooMany",
      });
    });
  });

  describe("with an account", () => {
    it("publishes under the account's pseudonym and links the holder", async () => {
      const u = await mkUser("c1", "Camille");
      const t = await newToken();
      const r = await claimToken(t.code, input({ pseudonym: "Ignored" }), { keyHash: hA, userId: u.id }, "fr", NOW);
      expect(r.ok).toBe(true);
      const [p] = await passagesOf(t.id);
      expect(p.receiver).toMatchObject({ pseudonym: "Camille", userId: u.id, browserToken: hA });
    });

    it("recognises the current holder through the account and writes nothing", async () => {
      const u = await mkUser("c2", "Dana");
      const t = await newToken();
      await claimToken(t.code, input(), { keyHash: hA, userId: u.id }, "fr", NOW);
      const r = await claimToken(t.code, input(), { keyHash: hB, userId: u.id }, "fr", NOW);
      expect(r).toEqual({ ok: false, reason: "currentHolder" });
      expect(await passagesOf(t.id)).toHaveLength(1);
    });

    it("lets a logged-in giver add a version without a browser key", async () => {
      const u = await mkUser("c3", "Elie");
      const t = await newToken();
      await claimToken(t.code, input(), { keyHash: hA, userId: u.id }, "fr", NOW);
      await claimToken(t.code, input({ pseudonym: "Bob" }), { keyHash: hB, userId: null }, "fr", NOW);
      const [, second] = await passagesOf(t.id);
      const r = await addGiverStory(
        second.id,
        "Ma version",
        { keyHash: null, user: { id: u.id, pseudonym: "Elie", pseudonymMasked: false } },
        "fr",
      );
      expect(r).toEqual({ ok: true, code: t.code });
    });

    it("does not let a second account on the same browser act as the first account's holder", async () => {
      const alice = await mkUser("s1", "Alice");
      const bob = await mkUser("s2", "Bob");
      const asBob = { keyHash: hA, user: { id: bob.id, pseudonym: "Bob", pseudonymMasked: false } };
      const loggedOut = { keyHash: hA, user: null };

      // Alice claims t1 logged in on the shared browser.
      const t1 = await newToken();
      await claimToken(t1.code, input(), { keyHash: hA, userId: alice.id }, "fr", NOW);
      expect(await getViewer(t1.id, asBob)).toMatchObject({
        isCurrentHolder: false,
        isFormerHolder: false,
        receivedPassageIds: [],
        givenPassageIds: [],
      });
      // Logged out, the browser is still recognised.
      expect((await getViewer(t1.id, loggedOut)).isCurrentHolder).toBe(true);
      expect(await claimToken(t1.code, input(), { keyHash: hA, userId: null }, "fr", NOW)).toEqual({
        ok: false,
        reason: "currentHolder",
      });
      // Bob can claim it from Alice on the same browser.
      const r = await claimToken(t1.code, input({ date: "2026-06-11" }), { keyHash: hA, userId: bob.id }, "fr", NOW);
      expect(r).toMatchObject({ ok: true, passageNumber: 2 });
      const [, second] = await passagesOf(t1.id);
      expect(second.receiver).toMatchObject({ userId: bob.id, pseudonym: "Bob" });

      // Alice gave t2 to a stranger: Bob cannot add the giver's version, the logged-out browser still can.
      const t2 = await newToken();
      await claimToken(t2.code, input(), { keyHash: hA, userId: alice.id }, "fr", NOW);
      await claimToken(t2.code, input({ pseudonym: "Zoé" }), { keyHash: hC, userId: null }, "fr", NOW);
      const [, given] = await passagesOf(t2.id);
      expect((await getViewer(t2.id, asBob)).givenPassageIds).toEqual([]);
      expect(await addGiverStory(given.id, "Ma version", asBob, "fr")).toEqual({ ok: false, reason: "notGiver" });
      expect((await getViewer(t2.id, loggedOut)).givenPassageIds).toEqual([given.id]);
      expect(await addGiverStory(given.id, "Ma version", loggedOut, "fr")).toEqual({ ok: true, code: t2.code });
    });
  });

  describe("after a disputed passage", () => {
    it("goes on from the holder before it: giver, date and current holder", async () => {
      const t = await newToken();
      await claimToken(t.code, input({ date: "2026-06-01" }), { keyHash: hA, userId: null }, "fr", NOW);
      await claimToken(t.code, input({ pseudonym: "Xavier", date: "2026-06-10" }), { keyHash: hB, userId: null }, "fr", NOW);
      const [alice, xavier] = await passagesOf(t.id);
      await db.passage.update({ where: { id: xavier.id }, data: { disputed: true } });

      // Alice holds it again: she cannot claim it, and Xavier is no holder at all.
      expect(await getViewer(t.id, { keyHash: hA, user: null })).toMatchObject({ isCurrentHolder: true });
      expect(await getViewer(t.id, { keyHash: hB, user: null })).toMatchObject({ isCurrentHolder: false, isFormerHolder: false });
      expect(await claimToken(t.code, input(), { keyHash: hA, userId: null }, "fr", NOW)).toEqual({ ok: false, reason: "currentHolder" });

      // The real receiver may date it before the disputed claim; Alice is the giver.
      const r = await claimToken(t.code, input({ pseudonym: "Carole", date: "2026-06-05" }), { keyHash: hC, userId: null }, "fr", NOW);
      expect(r).toMatchObject({ ok: true, passageNumber: 2 });
      const carole = (await passagesOf(t.id)).find((p) => p.receiver.pseudonym === "Carole")!;
      expect(carole.giverId).toBe(alice.receiverId);
      expect(carole.type).toBe("GOOD_DEED");
      expect(carole.createdAt.getTime()).toBeGreaterThan(xavier.createdAt.getTime());
      expect(await getViewer(t.id, { keyHash: hC, user: null })).toMatchObject({ isCurrentHolder: true });
      expect(await getViewer(t.id, { keyHash: hA, user: null })).toMatchObject({ isCurrentHolder: false, isFormerHolder: true });
      expect((await getTokenView(t.code))?.summary).toMatchObject({ holderName: "Carole", goodDeeds: 1 });
    });

    it("starts the chain again when the only passage is disputed", async () => {
      const t = await newToken();
      await claimToken(t.code, input({ pseudonym: "Xavier" }), { keyHash: hB, userId: null }, "fr", NOW);
      const [xavier] = await passagesOf(t.id);
      await db.passage.update({ where: { id: xavier.id }, data: { disputed: true } });
      expect((await getTokenView(t.code))?.summary).toBeNull();
      const r = await claimToken(t.code, input({ pseudonym: "Carole" }), { keyHash: hC, userId: null }, "fr", NOW);
      expect(r).toMatchObject({ ok: true, passageNumber: 1 });
      const carole = (await passagesOf(t.id)).find((p) => p.receiver.pseudonym === "Carole")!;
      expect(carole).toMatchObject({ giverId: null, type: "ORIGIN" });
      expect(carole.stories[0].authorRole).toBe("ORIGIN");
    });
  });

  describe("addGiverStory", () => {
    async function twoPassages() {
      const t = await newToken();
      await claimToken(t.code, input(), { keyHash: hA, userId: null }, "fr", NOW);
      await claimToken(t.code, input({ pseudonym: "Bob" }), { keyHash: hB, userId: null }, "fr", NOW);
      const ps = await passagesOf(t.id);
      return { t, second: ps[1] };
    }

    it("lets the giver add a version once", async () => {
      const { t, second } = await twoPassages();
      expect(await addGiverStory(second.id, "Ma version", { keyHash: hA, user: null }, "fr")).toEqual({
        ok: true,
        code: t.code,
      });
      const story = await db.story.findFirst({
        where: { passageId: second.id, authorRole: "GIVER" },
      });
      expect(story?.authorId).toBe(second.giverId);
      expect(await addGiverStory(second.id, "Encore", { keyHash: hA, user: null }, "fr")).toEqual({
        ok: false,
        reason: "alreadyExists",
      });
    });

    it("refuses a new version once moderation closed the passage to the giver", async () => {
      const { second } = await twoPassages();
      await db.passage.update({ where: { id: second.id }, data: { giverVersionClosed: true } });
      expect(await addGiverStory(second.id, "Ma version", { keyHash: hA, user: null }, "fr")).toEqual({
        ok: false,
        reason: "closed",
      });
      expect(await db.story.count({ where: { passageId: second.id, authorRole: "GIVER" } })).toBe(0);
    });

    it("refuses another key, the origin and unknown passages", async () => {
      const { t, second } = await twoPassages();
      expect(await addGiverStory(second.id, "Ma version", { keyHash: hC, user: null }, "fr")).toEqual({
        ok: false,
        reason: "notGiver",
      });
      const [origin] = await passagesOf(t.id);
      expect(await addGiverStory(origin.id, "Ma version", { keyHash: hA, user: null }, "fr")).toEqual({
        ok: false,
        reason: "notGiver",
      });
      expect(await addGiverStory("missing", "Ma version", { keyHash: hA, user: null }, "fr")).toEqual({
        ok: false,
        reason: "notFound",
      });
    });

    it("refuses a disputed passage", async () => {
      const { second } = await twoPassages();
      await db.passage.update({ where: { id: second.id }, data: { disputed: true } });
      expect(await addGiverStory(second.id, "Ma version", { keyHash: hA, user: null }, "fr")).toEqual({
        ok: false,
        reason: "disputed",
      });
    });
  });
});
