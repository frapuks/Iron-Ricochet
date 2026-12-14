import "dotenv/config";
import { randomBytes, randomInt } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";
import { monthStartDate } from "@/lib/paris-date";
import { getTokenOfTheMonthView } from "./token-of-the-month-view";

describe.skipIf(!process.env.DATABASE_URL)("token of the month view", () => {
  const salt = randomBytes(4).toString("hex");
  const pad = (n: number) => String(n).padStart(2, "0");
  const year = 2200 + randomInt(700);
  const m = 1 + randomInt(9); // leaves room for later months in the same year
  const monthOf = (n: number) => `${year}-${pad(n)}`;
  const at = (n: number) => new Date(`${monthOf(n)}-15T12:00:00Z`);

  let batchId = "";
  const holderIds: string[] = [];
  const tokenIds: string[] = [];
  const months: string[] = [];
  let code = "";
  const pid: Record<string, string> = {};

  async function mkToken() {
    const token = await db.token.create({ data: { code: generateTokenCode(), batchId } });
    tokenIds.push(token.id);
    return token;
  }
  async function mkHolder(name: string, masked = false) {
    const h = await db.holder.create({
      data: { pseudonym: name, pseudonymMasked: masked, browserToken: `${name}-${randomBytes(3).toString("hex")}` },
    });
    holderIds.push(h.id);
    return h;
  }
  async function mkPassage(
    tokenId: string,
    key: string,
    o: {
      type?: "ORIGIN" | "GOOD_DEED";
      day: number;
      city: string;
      lat: number;
      lng: number;
      consent: boolean;
      disputed?: boolean;
      receiver: { id: string };
      stories: { role: "ORIGIN" | "RECEIVER" | "GIVER"; text: string; hidden?: boolean }[];
    },
  ) {
    const p = await db.passage.create({
      data: {
        tokenId,
        receiverId: o.receiver.id,
        type: o.type ?? "GOOD_DEED",
        date: new Date(`2025-01-${pad(o.day)}T00:00:00Z`),
        lat: o.lat,
        lng: o.lng,
        locationPrecision: "CITY",
        locationLabel: o.city,
        tokenOfTheMonthConsent: o.consent,
        disputed: o.disputed ?? false,
      },
    });
    pid[key] = p.id;
    for (const s of o.stories) {
      await db.story.create({
        data: {
          passageId: p.id,
          authorId: o.receiver.id,
          authorRole: s.role,
          text: s.text,
          language: "fr",
          hidden: s.hidden ?? false,
        },
      });
    }
  }

  beforeAll(async () => {
    batchId = (await db.batch.create({ data: { name: `monthview-${salt}`, quantity: 0 } })).id;
    const token = await mkToken();
    code = token.code;
    const julien = await mkHolder("Julien");
    const nadia = await mkHolder("Nadia");
    const leo = await mkHolder(`Leo${salt}`);
    const sara = await mkHolder(`Sara${salt}`);
    const max = await mkHolder(`Max${salt}`);
    const bad = await mkHolder(`Bad${salt}`, true);
    await mkPassage(token.id, "P0", {
      type: "ORIGIN", day: 1, city: "Mulhouse", lat: 47.7508, lng: 7.3359, consent: true, receiver: julien,
      stories: [{ role: "ORIGIN", text: `ORIG-${salt}` }],
    });
    await mkPassage(token.id, "P1", {
      day: 2, city: "Colmar", lat: 48.0794, lng: 7.3585, consent: true, receiver: nadia,
      stories: [
        { role: "RECEIVER", text: `SHARED-${salt}` },
        { role: "GIVER", text: `GIVER-${salt}` },
      ],
    });
    await mkPassage(token.id, "P2", {
      day: 3, city: "Colmar", lat: 48.0794, lng: 7.3585, consent: false, receiver: leo,
      stories: [{ role: "RECEIVER", text: `PRIVATE-${salt}` }],
    });
    await mkPassage(token.id, "P3", {
      day: 4, city: "Sélestat", lat: 48.2594, lng: 7.4538, consent: true, receiver: sara,
      stories: [{ role: "RECEIVER", text: `HIDDEN-${salt}`, hidden: true }],
    });
    await mkPassage(token.id, "P4", {
      day: 5, city: "Strasbourg", lat: 48.5734, lng: 7.7521, consent: true, disputed: true, receiver: max,
      stories: [{ role: "RECEIVER", text: `DISPUTED-${salt}` }],
    });
    await mkPassage(token.id, "P5", {
      day: 6, city: "Strasbourg", lat: 48.5734, lng: 7.7521, consent: true, receiver: bad,
      stories: [{ role: "RECEIVER", text: `MASKED-${salt}` }],
    });

    const lonely = await mkToken();
    await mkPassage(lonely.id, "L0", {
      type: "ORIGIN", day: 1, city: "Lille", lat: 50.6292, lng: 3.0573, consent: true, receiver: julien,
      stories: [{ role: "ORIGIN", text: `LONELY-${salt}` }],
    });

    // Month m: the main token. Month m+1: the lonely one. m+2: a row only for the previous month.
    for (const [n, t] of [[m, token.id], [m + 1, lonely.id]] as const) {
      months.push(monthOf(n));
      await db.tokenOfTheMonth.create({ data: { tokenId: t, month: monthStartDate(monthOf(n)) } });
    }
  });

  afterAll(async () => {
    await db.tokenOfTheMonth.deleteMany({ where: { month: { in: months.map(monthStartDate) } } });
    await db.passage.deleteMany({ where: { tokenId: { in: tokenIds } } });
    await db.holder.deleteMany({ where: { id: { in: holderIds } } });
    await db.token.deleteMany({ where: { id: { in: tokenIds } } });
    await db.batch.delete({ where: { id: batchId } });
  });

  it("orders passages newest first, origin last, and shares only the consented visible ones", async () => {
    const view = await getTokenOfTheMonthView(at(m));
    expect(view).not.toBeNull();
    const byId = Object.fromEntries(view!.passages.map((p) => [p.id, p]));
    expect(view!.passages.map((p) => p.id)).toEqual(["P5", "P4", "P3", "P2", "P1", "P0"].map((k) => pid[k]));
    expect(view!.month).toBe(monthOf(m));

    expect(byId[pid.P1].shared).toMatchObject({
      name: "Nadia",
      role: "RECEIVER",
      story: { text: `SHARED-${salt}`, language: "fr", editedAt: null },
    });
    expect(byId[pid.P0].shared?.role).toBe("ORIGIN");
    expect(byId[pid.P0].shared?.story.text).toBe(`ORIG-${salt}`);
    expect(byId[pid.P5].shared?.name).toEqual({ masked: true });
    for (const k of ["P2", "P3", "P4"]) expect(byId[pid[k]].shared).toBeNull();
    expect(byId[pid.P4].disputed).toBe(true);
  });

  it("counts like the token summary and rounds the points", async () => {
    const view = (await getTokenOfTheMonthView(at(m)))!;
    expect(view.goodDeeds).toBe(5);
    expect(view.cities).toBe(4);
    expect(view.startCity).toBe("Mulhouse");
    expect(view.currentCity).toBe("Strasbourg");
    expect(view.points[0]).toEqual({ lat: 47.75, lng: 7.34, label: "Mulhouse" });
    expect(view.points).toHaveLength(6);
    expect(view.points[5].label).toBe("Strasbourg");
  });

  it("never leaks private text, names or the token code", async () => {
    const json = JSON.stringify(await getTokenOfTheMonthView(at(m)));
    for (const forbidden of [
      "PRIVATE-", "HIDDEN-", "DISPUTED-", "GIVER-",
      `Leo${salt}`, `Sara${salt}`, `Max${salt}`, `Bad${salt}`, code,
    ]) {
      expect(json).not.toContain(forbidden);
    }
  });

  it("returns null without a row for the current month, even with one for the previous month", async () => {
    expect(await getTokenOfTheMonthView(at(m + 2))).toBeNull();
    expect(await getTokenOfTheMonthView(new Date(`${year + 1}-01-15T12:00:00Z`))).toBeNull();
  });

  it("handles a token with only an origin passage", async () => {
    const view = (await getTokenOfTheMonthView(at(m + 1)))!;
    expect(view.goodDeeds).toBe(0);
    expect(view.cities).toBe(1);
    expect(view.startCity).toBe("Lille");
    expect(view.startCity).toBe(view.currentCity);
  });
});
