import "dotenv/config";
import { randomBytes, randomInt } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";
import { monthStartDate } from "@/lib/paris-date";
import {
  drawTokenOfTheMonth,
  findEligibleTokenIds,
  getTokenOfTheMonthId,
  poolWithoutPrevious,
} from "./token-of-the-month";

describe("poolWithoutPrevious", () => {
  it("drops the previous token unless it is the only one", () => {
    expect(poolWithoutPrevious(["a", "b"], "a")).toEqual(["b"]);
    expect(poolWithoutPrevious(["a"], "a")).toEqual(["a"]);
    expect(poolWithoutPrevious(["a"], null)).toEqual(["a"]);
  });
});

describe.skipIf(!process.env.DATABASE_URL)("token of the month", () => {
  const salt = randomBytes(4).toString("hex");
  const pad = (n: number) => String(n).padStart(2, "0");
  const year = 2200 + randomInt(700);
  const monthNumber = 1 + randomInt(11); // never December: the next month stays in the same year
  const monthOf = (n: number) => `${year}-${pad(n)}`;
  const at = (n: number) => new Date(`${monthOf(n)}-15T12:00:00Z`);
  const now = at(monthNumber);
  const next = at(monthNumber + 1);
  // A month well apart from the others, for cases that must not see an earlier draw.
  const fresh = (n: number) => new Date(`${year + 1}-${pad(n)}-15T12:00:00Z`);

  let batchId = "";
  const ids: Record<string, string> = {};
  const holderIds: string[] = [];
  const tokenIds: string[] = [];
  const months: string[] = [];

  async function mkToken(
    name: string,
    opts: { type: "ORIGIN" | "GOOD_DEED"; consent: boolean; disputed?: boolean; stories: { role: "ORIGIN" | "RECEIVER" | "GIVER"; hidden: boolean }[] },
  ) {
    const token = await db.token.create({ data: { code: generateTokenCode(), batchId } });
    tokenIds.push(token.id);
    ids[name] = token.id;
    const holder = await db.holder.create({ data: { pseudonym: `${name}-${salt}`, browserToken: `${name}-${salt}` } });
    holderIds.push(holder.id);
    const passage = await db.passage.create({
      data: {
        tokenId: token.id,
        receiverId: holder.id,
        type: opts.type,
        date: new Date("2025-01-01T00:00:00Z"),
        lat: 45,
        lng: 4,
        locationPrecision: "CITY",
        locationLabel: "Lyon",
        tokenOfTheMonthConsent: opts.consent,
        disputed: opts.disputed ?? false,
      },
    });
    for (const s of opts.stories) {
      await db.story.create({
        data: { passageId: passage.id, authorId: holder.id, authorRole: s.role, text: "t", language: "fr", hidden: s.hidden },
      });
    }
  }

  beforeAll(async () => {
    batchId = (await db.batch.create({ data: { name: `month-${salt}`, quantity: 0 } })).id;
    await mkToken("A", { type: "GOOD_DEED", consent: true, stories: [{ role: "RECEIVER", hidden: false }] });
    await mkToken("B", { type: "GOOD_DEED", consent: false, stories: [{ role: "RECEIVER", hidden: false }] });
    await mkToken("C", { type: "GOOD_DEED", consent: true, disputed: true, stories: [{ role: "RECEIVER", hidden: false }] });
    await mkToken("D", { type: "GOOD_DEED", consent: true, stories: [{ role: "RECEIVER", hidden: true }] });
    await mkToken("E", { type: "ORIGIN", consent: true, stories: [{ role: "ORIGIN", hidden: false }] });
    await mkToken("F", {
      type: "GOOD_DEED",
      consent: true,
      stories: [
        { role: "RECEIVER", hidden: true },
        { role: "GIVER", hidden: false },
      ],
    });
  });

  afterAll(async () => {
    await db.tokenOfTheMonth.deleteMany({ where: { month: { in: months.map(monthStartDate) } } });
    await db.passage.deleteMany({ where: { tokenId: { in: tokenIds } } });
    await db.holder.deleteMany({ where: { id: { in: holderIds } } });
    await db.token.deleteMany({ where: { id: { in: tokenIds } } });
    await db.batch.delete({ where: { id: batchId } });
  });

  const track = (...dates: Date[]) => dates.forEach((d) => months.push(d.toISOString().slice(0, 7)));

  it("finds the tokens with a consented, disputed-free passage and a visible giver-or-receiver story", async () => {
    const eligible = await findEligibleTokenIds();
    expect(eligible).toContain(ids.A);
    expect(eligible).toContain(ids.E);
    for (const n of ["B", "C", "D", "F"]) expect(eligible).not.toContain(ids[n]);
  });

  it("draws once per month, never twice, and avoids the previous token the next month", async () => {
    track(now, next);
    const first = await drawTokenOfTheMonth(now, { pick: (list) => (list.includes(ids.A) ? ids.A : list[0]) });
    expect(first).toEqual({ status: "drawn", tokenId: ids.A });
    expect(await getTokenOfTheMonthId(now)).toBe(ids.A);

    const pick = vi.fn((list: string[]) => list[0]);
    expect(await drawTokenOfTheMonth(now, { pick })).toEqual({ status: "exists" });
    expect(pick).not.toHaveBeenCalled();
    expect(await getTokenOfTheMonthId(now)).toBe(ids.A);

    const nextPick = vi.fn((list: string[]) => (list.includes(ids.E) ? ids.E : list[0]));
    const second = await drawTokenOfTheMonth(next, { pick: nextPick });
    expect(second.status).toBe("drawn");
    const pool = nextPick.mock.calls[0][0];
    expect(pool).not.toContain(ids.A);
    expect(pool).toContain(ids.E);
  });

  it("lets two concurrent draws produce one row", async () => {
    const m = 1 + randomInt(11);
    const day = fresh(m);
    track(day);
    const deps = { findEligible: async () => [ids.A, ids.E], pick: (list: string[]) => list[0] };
    const results = await Promise.all([drawTokenOfTheMonth(day, deps), drawTokenOfTheMonth(day, deps)]);
    expect(results.map((r) => r.status).sort()).toEqual(["drawn", "exists"]);
    expect(await db.tokenOfTheMonth.count({ where: { month: monthStartDate(day.toISOString().slice(0, 7)) } })).toBe(1);
    // The month after a drawn one has no row: never an earlier month.
    expect(await getTokenOfTheMonthId(fresh(m + 1))).toBeNull();
  });

  it("writes nothing when no token is eligible", async () => {
    const day = new Date(`${year + 2}-${pad(1 + randomInt(11))}-15T12:00:00Z`);
    track(day);
    expect(await drawTokenOfTheMonth(day, { findEligible: async () => [] })).toEqual({ status: "none" });
    expect(await getTokenOfTheMonthId(day)).toBeNull();
  });
});
