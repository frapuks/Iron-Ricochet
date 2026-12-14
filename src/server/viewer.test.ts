import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";
import { getViewer } from "./viewer";

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("getViewer", () => {
  const salt = Math.random().toString(36).slice(2, 10);
  const hashA = `hash-a-${salt}`;
  const hashB = `hash-b-${salt}`;
  const hashC = `hash-c-${salt}`;
  let tokenId = "";
  let batchId = "";
  let passageAB = "";
  const holderIds: string[] = [];
  const userIds: string[] = [];
  let userU = { id: "", pseudonym: "Ulysse", pseudonymMasked: false };
  let holderCId = "";
  let passageBC = "";

  beforeAll(async () => {
    const batch = await db.batch.create({
      data: { name: `viewer-${salt}`, quantity: 1 },
    });
    batchId = batch.id;
    const token = await db.token.create({
      data: { code: generateTokenCode(), batchId },
    });
    tokenId = token.id;
    const mk = async (pseudonym: string, browserToken: string) => {
      const h = await db.holder.create({ data: { pseudonym, browserToken } });
      holderIds.push(h.id);
      return h;
    };
    const a = await mk("Alice", hashA);
    const b = await mk("Bob", hashB);
    const c = await mk("Carla", hashC);
    const u = await db.user.create({
      data: { email: `viewer-${salt}@test.local`, passwordHash: "x", pseudonym: "Ulysse" },
    });
    userIds.push(u.id);
    userU = { id: u.id, pseudonym: "Ulysse", pseudonymMasked: false };
    holderCId = c.id;
    const base = {
      tokenId,
      lat: 48.8,
      lng: 2.3,
      locationPrecision: "CITY" as const,
      locationLabel: "Paris",
    };
    await db.passage.create({
      data: {
        ...base,
        receiverId: a.id,
        type: "ORIGIN",
        date: new Date("2026-01-01"),
      },
    });
    const ab = await db.passage.create({
      data: {
        ...base,
        giverId: a.id,
        receiverId: b.id,
        type: "GOOD_DEED",
        date: new Date("2026-02-01"),
      },
    });
    passageAB = ab.id;
    const bc = await db.passage.create({
      data: {
        ...base,
        giverId: b.id,
        receiverId: c.id,
        type: "GOOD_DEED",
        date: new Date("2026-03-01"),
      },
    });
    passageBC = bc.id;
    // A later holder row for Alice's browser, on another token: the latest pseudonym wins.
    const other = await db.token.create({
      data: { code: generateTokenCode(), batchId },
    });
    const a2 = await mk("Alice 2", hashA);
    await db.passage.create({
      data: {
        ...base,
        tokenId: other.id,
        receiverId: a2.id,
        type: "ORIGIN",
        date: new Date("2026-04-01"),
      },
    });
  });

  afterAll(async () => {
    await db.passage.deleteMany({ where: { token: { batchId } } });
    await db.token.deleteMany({ where: { batchId } });
    await db.batch.delete({ where: { id: batchId } });
    await db.holder.deleteMany({ where: { id: { in: holderIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
  });
  const anon = (keyHash: string | null) => ({ keyHash, user: null });

  it("recognizes the current holder", async () => {
    const v = await getViewer(tokenId, anon(hashC));
    expect(v.isCurrentHolder).toBe(true);
    expect(v.isFormerHolder).toBe(false);
    expect(v.givenPassageIds).toEqual([]);
  });

  it("recognizes a former holder and what they gave", async () => {
    const v = await getViewer(tokenId, anon(hashA));
    expect(v.isCurrentHolder).toBe(false);
    expect(v.isFormerHolder).toBe(true);
    expect(v.givenPassageIds).toEqual([passageAB]);
  });

  it("treats unknown and null hashes as strangers", async () => {
    const empty = {
      isCurrentHolder: false,
      isFormerHolder: false,
      givenPassageIds: [],
      receivedPassageIds: [],
      knownPseudonym: null,
      editableStoryIds: [],
    };
    expect(await getViewer(tokenId, anon(`nope-${salt}`))).toEqual(empty);
    expect(await getViewer(tokenId, anon(null))).toEqual(empty);
  });

  it("returns the latest known pseudonym across tokens", async () => {
    expect((await getViewer(tokenId, anon(hashA))).knownPseudonym).toBe("Alice 2");
    expect((await getViewer(tokenId, anon(hashB))).knownPseudonym).toBe("Bob");
  });

  it("recognises an account through its holder, without a browser key", async () => {
    await db.holder.update({ where: { id: holderCId }, data: { userId: userU.id, browserToken: null } });
    const v = await getViewer(tokenId, { keyHash: null, user: userU });
    expect(v.isCurrentHolder).toBe(true);
    expect(v.knownPseudonym).toBe("Ulysse");
    expect(v.receivedPassageIds).toEqual([passageBC]);
  });

  it("unites the browser key and the account", async () => {
    await db.holder.update({ where: { id: holderCId }, data: { userId: userU.id, browserToken: `other-${salt}` } });
    const v = await getViewer(tokenId, { keyHash: hashA, user: userU });
    expect(v.isCurrentHolder).toBe(true);
    expect(v.receivedPassageIds).toHaveLength(2);
    expect(v.givenPassageIds).toEqual([passageAB]);
  });

  it("lists the account's stories only, and nothing once logged out", async () => {
    await db.holder.update({ where: { id: holderCId }, data: { userId: userU.id, browserToken: hashC } });
    const st = await db.story.create({
      data: { passageId: passageBC, authorId: holderCId, authorRole: "RECEIVER", text: "mine", language: "fr" },
    });
    const bob = holderIds[1];
    await db.story.create({
      data: { passageId: passageAB, authorId: bob, authorRole: "RECEIVER", text: "not mine", language: "fr" },
    });
    expect((await getViewer(tokenId, { keyHash: null, user: userU })).editableStoryIds).toEqual([st.id]);
    expect((await getViewer(tokenId, anon(hashC))).editableStoryIds).toEqual([]);
  });

  it("offers no pseudonym to a masked logged-in account", async () => {
    const v = await getViewer(tokenId, { keyHash: null, user: { ...userU, pseudonymMasked: true } });
    expect(v.knownPseudonym).toBeNull();
  });

  it("never offers a masked pseudonym", async () => {
    const hashD = `d-${salt}`;
    const d = await db.holder.create({ data: { pseudonym: "Masked Max", browserToken: hashD, pseudonymMasked: true } });
    holderIds.push(d.id);
    await db.passage.create({
      data: {
        tokenId, receiverId: d.id, type: "ORIGIN", date: new Date("2020-01-01"),
        lat: 0, lng: 0, locationPrecision: "CITY", locationLabel: "Paris",
      },
    });
    expect((await getViewer(tokenId, anon(hashD))).knownPseudonym).toBeNull();
  });
});
