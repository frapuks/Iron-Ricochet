import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";
import { listMyTokens, markTokenSeen } from "./my-tokens";

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("my tokens", () => {
  const salt = Math.random().toString(36).slice(2, 10);
  let batchId = "";
  const userIds: string[] = [];
  const holderIds: string[] = [];
  let u = "";
  let other = "";
  const ids: Record<string, string> = {};
  const codes: Record<string, string> = {};
  const now = new Date("2026-12-14T12:00:00Z");

  async function mkUser(tag: string) {
    const x = await db.user.create({ data: { email: `${tag}-${salt}@test.local`, passwordHash: "x", pseudonym: tag } });
    userIds.push(x.id);
    return x.id;
  }
  async function pass(tokenKey: string, userId: string, date: string, city: string, createdAt: string) {
    const h = await db.holder.create({ data: { pseudonym: "H", userId } });
    holderIds.push(h.id);
    await db.passage.create({
      data: {
        tokenId: ids[tokenKey],
        receiverId: h.id,
        type: "ORIGIN",
        date: new Date(`${date}T00:00:00Z`),
        lat: 45,
        lng: 4,
        locationPrecision: "CITY",
        locationLabel: city,
        createdAt: new Date(createdAt),
      },
    });
  }

  beforeAll(async () => {
    batchId = (await db.batch.create({ data: { name: `mytokens-${salt}`, quantity: 0 } })).id;
    for (const k of ["t1", "t2", "t3", "t4"]) {
      codes[k] = generateTokenCode();
      ids[k] = (await db.token.create({ data: { code: codes[k], batchId } })).id;
    }
    u = await mkUser("u");
    other = await mkUser("o");
    await pass("t1", u, "2026-12-11", "Lyon", "2026-12-11T10:00:00Z");
    await pass("t2", other, "2026-12-01", "Metz", "2026-12-01T10:00:00Z");
    await pass("t2", u, "2026-12-02", "Nancy", "2026-12-02T10:00:00Z");
    await pass("t2", other, "2026-12-03", "Colmar", "2026-12-03T10:00:00Z");
    await pass("t2", other, "2026-12-04", "Dijon", "2026-12-04T10:00:00Z");
    await pass("t3", u, "2026-12-05", "Brest", "2026-12-05T10:00:00Z");
    await pass("t3", other, "2026-12-06", "Lille", "2026-12-06T10:00:00Z");
    await pass("t3", u, "2026-12-07", "Brest", "2026-12-07T10:00:00Z");
    await pass("t4", other, "2026-12-08", "Nice", "2026-12-08T10:00:00Z");
  });

  afterAll(async () => {
    await db.tokenLastSeen.deleteMany({ where: { userId: { in: userIds } } });
    await db.passage.deleteMany({ where: { token: { batchId } } });
    await db.token.deleteMany({ where: { batchId } });
    await db.batch.delete({ where: { id: batchId } });
    await db.holder.deleteMany({ where: { id: { in: holderIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("lists held tokens as current with the days held", async () => {
    const { current } = await listMyTokens(u, now);
    const t1 = current.find((c) => c.code === codes.t1);
    expect(t1).toMatchObject({ heldSinceDays: 3, newPassages: 0, passages: 1, cities: 1 });
  });

  it("lists passed-on tokens as past with new passages and the current city", async () => {
    const { past } = await listMyTokens(u, now);
    const t2 = past.find((c) => c.code === codes.t2);
    expect(t2).toMatchObject({ newPassages: 2, currentCity: "Dijon", passages: 4, heldSinceDays: 0 });
  });

  it("clears the badge once seen and counts later passages again", async () => {
    await markTokenSeen(u, ids.t2, new Date("2026-12-10T00:00:00Z"));
    let t2 = (await listMyTokens(u, now)).past.find((c) => c.code === codes.t2);
    expect(t2?.newPassages).toBe(0);
    await pass("t2", other, "2026-12-11", "Reims", "2026-12-12T10:00:00Z");
    t2 = (await listMyTokens(u, now)).past.find((c) => c.code === codes.t2);
    expect(t2?.newPassages).toBe(1);
  });

  it("lists a looped token once, as current", async () => {
    const { current, past } = await listMyTokens(u, now);
    expect(current.filter((c) => c.code === codes.t3)).toHaveLength(1);
    expect(past.some((c) => c.code === codes.t3)).toBe(false);
  });

  it("never lists another user's tokens", async () => {
    const { current, past } = await listMyTokens(u, now);
    expect([...current, ...past].some((c) => c.code === codes.t4)).toBe(false);
  });
});
