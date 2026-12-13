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
    await db.passage.create({
      data: {
        ...base,
        giverId: b.id,
        receiverId: c.id,
        type: "GOOD_DEED",
        date: new Date("2026-03-01"),
      },
    });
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
  });

  it("recognizes the current holder", async () => {
    const v = await getViewer(tokenId, hashC);
    expect(v.isCurrentHolder).toBe(true);
    expect(v.isFormerHolder).toBe(false);
    expect(v.givenPassageIds).toEqual([]);
  });

  it("recognizes a former holder and what they gave", async () => {
    const v = await getViewer(tokenId, hashA);
    expect(v.isCurrentHolder).toBe(false);
    expect(v.isFormerHolder).toBe(true);
    expect(v.givenPassageIds).toEqual([passageAB]);
  });

  it("treats unknown and null hashes as strangers", async () => {
    const empty = {
      isCurrentHolder: false,
      isFormerHolder: false,
      givenPassageIds: [],
      knownPseudonym: null,
    };
    expect(await getViewer(tokenId, `nope-${salt}`)).toEqual(empty);
    expect(await getViewer(tokenId, null)).toEqual(empty);
  });

  it("returns the latest known pseudonym across tokens", async () => {
    expect((await getViewer(tokenId, hashA)).knownPseudonym).toBe("Alice 2");
    expect((await getViewer(tokenId, hashB)).knownPseudonym).toBe("Bob");
  });
});
