import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";
import { getTokenView, tokenExists } from "./token-view";

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("token view", () => {
  let batchId: string;
  const holderIds: string[] = [];
  const codes: string[] = [];

  async function holder(pseudonym: string) {
    const h = await db.holder.create({ data: { pseudonym } });
    holderIds.push(h.id);
    return h.id;
  }
  async function token() {
    const code = generateTokenCode();
    codes.push(code);
    const t = await db.token.create({ data: { code, batchId } });
    return { code, id: t.id };
  }
  async function passage(
    tokenId: string,
    receiverId: string,
    over: Partial<{ type: "ORIGIN" | "GOOD_DEED"; date: string; label: string; giverId: string; disputed: boolean; createdAt: Date }> = {},
  ) {
    return db.passage.create({
      data: {
        tokenId,
        receiverId,
        giverId: over.giverId,
        type: over.type ?? "GOOD_DEED",
        date: new Date(`${over.date ?? "2026-03-10"}T00:00:00Z`),
        lat: 45,
        lng: 4,
        locationPrecision: "CITY",
        locationLabel: over.label ?? "Lyon",
        disputed: over.disputed ?? false,
        ...(over.createdAt ? { createdAt: over.createdAt } : {}),
      },
    });
  }
  function story(
    passageId: string,
    authorId: string,
    authorRole: "ORIGIN" | "RECEIVER" | "GIVER",
    text: string,
    hidden = false,
  ) {
    return db.story.create({ data: { passageId, authorId, authorRole, text, language: "fr", hidden } });
  }

  beforeAll(async () => {
    batchId = (await db.batch.create({ data: { name: "view-test", quantity: 0 } })).id;
  });

  afterAll(async () => {
    const tokens = await db.token.findMany({ where: { batchId }, select: { id: true } });
    const tokenIds = tokens.map((t) => t.id);
    await db.story.deleteMany({ where: { passage: { tokenId: { in: tokenIds } } } });
    await db.passage.deleteMany({ where: { tokenId: { in: tokenIds } } });
    await db.token.deleteMany({ where: { batchId } });
    await db.batch.delete({ where: { id: batchId } });
    await db.holder.deleteMany({ where: { id: { in: holderIds } } });
  });

  it("returns null for an unknown token and reports existence", async () => {
    expect(await getTokenView("ZZZZ-ZZZZ-ZZZZ")).toBeNull();
    expect(await tokenExists("ZZZZ-ZZZZ-ZZZZ")).toBe(false);
    const t = await token();
    expect(await tokenExists(t.code)).toBe(true);
  });

  it("returns no passages and a null summary for a token without passage", async () => {
    const t = await token();
    expect(await getTokenView(t.code)).toEqual({ code: t.code, passages: [], summary: null });
  });

  it("orders passages most recent first with ORIGIN last, and attaches stories to the right slots", async () => {
    const t = await token();
    const a = await holder("Alice");
    const b = await holder("Bob");
    const c = await holder("Cleo");
    const origin = await passage(t.id, a, { type: "ORIGIN", date: "2026-03-10", label: "Lyon" });
    const p2 = await passage(t.id, b, { date: "2026-04-01", label: "Nantes", giverId: a });
    const p3 = await passage(t.id, c, { date: "2026-05-01", label: "Lyon", giverId: b });
    await story(origin.id, a, "ORIGIN", "origin text");
    await story(p2.id, b, "RECEIVER", "bob received");
    await story(p2.id, a, "GIVER", "alice gave");

    const view = await getTokenView(t.code);
    expect(view!.passages.map((p) => p.id)).toEqual([p3.id, p2.id, origin.id]);
    const v2 = view!.passages[1];
    expect(v2.receiverStory).toMatchObject({ hidden: false, text: "bob received", language: "fr", editedAt: null });
    expect(v2.giverStory).toMatchObject({ hidden: false, text: "alice gave", language: "fr", editedAt: null });
    expect(v2.originStory).toBeNull();
    expect(v2.giverName).toBe("Alice");
    expect(view!.passages[2].originStory).toMatchObject({ hidden: false, text: "origin text", language: "fr", editedAt: null });
    expect(view!.passages[0].receiverStory).toBeNull();
    expect(view!.summary).toEqual({
      goodDeeds: 2,
      cities: 2,
      since: "2026-03",
      holderName: "Cleo",
      startCity: "Lyon",
      currentCity: "Lyon",
    });
  });

  it("uses createdAt as tiebreak and keeps the calendar date (no timezone shift)", async () => {
    const t = await token();
    const a = await holder("A");
    const first = await passage(t.id, a, { date: "2026-01-01", createdAt: new Date("2026-01-01T10:00:00Z") });
    const second = await passage(t.id, a, { date: "2026-01-01", createdAt: new Date("2026-01-01T11:00:00Z") });
    const view = await getTokenView(t.code);
    expect(view!.passages.map((p) => p.id)).toEqual([second.id, first.id]);
    // A local-time format in a UTC- zone would give 2025-12-31.
    expect(view!.passages[0].date).toBe("2026-01-01");
  });

  it("exposes the story id and its edit date in Paris time", async () => {
    const t = await token();
    const a = await holder("A");
    const p = await passage(t.id, a, { type: "ORIGIN" });
    const st = await story(p.id, a, "ORIGIN", "edited text");
    await db.story.update({ where: { id: st.id }, data: { editedAt: new Date("2026-12-14T10:00:00Z") } });
    const view = await getTokenView(t.code);
    expect(view!.passages[0].originStory).toEqual({
      hidden: false,
      id: st.id,
      text: "edited text",
      language: "fr",
      editedAt: "2026-12-14",
    });
  });

  it("never returns the text of a hidden story", async () => {
    const t = await token();
    const a = await holder("A");
    const b = await holder("B");
    const p = await passage(t.id, b, { giverId: a });
    await story(p.id, b, "RECEIVER", "SECRET-HIDDEN-RECEIVER", true);
    await story(p.id, a, "GIVER", "visible giver text");
    const view = await getTokenView(t.code);
    expect(view!.passages[0].receiverStory).toEqual({ hidden: true, id: expect.any(String) });
    expect(view!.passages[0].giverStory).toMatchObject({ hidden: false, text: "visible giver text" });
    expect(JSON.stringify(view)).not.toContain("SECRET-HIDDEN-RECEIVER");
  });

  it("shows a masked pseudonym as { masked: true } and never leaks the original", async () => {
    const t = await token();
    const a = await holder("Alice");
    const masked = await holder("LeRoiDesArnaques");
    const c = await holder("Carl");
    await db.holder.update({ where: { id: masked }, data: { pseudonymMasked: true } });
    await passage(t.id, a, { type: "ORIGIN", date: "2026-01-01" });
    await passage(t.id, masked, { giverId: a, date: "2026-02-01" });
    await passage(t.id, c, { giverId: masked, date: "2026-03-01" });
    const view = await getTokenView(t.code);
    const [p3, p2] = view!.passages;
    expect(p2.receiverName).toEqual({ masked: true });
    expect(p3.giverName).toEqual({ masked: true });
    expect(p3.receiverName).toBe("Carl");
    expect(JSON.stringify(view)).not.toContain("LeRoiDesArnaques");
    // The current holder, masked.
    const t2 = await token();
    const m2 = await holder("LeRoiDesArnaques");
    await db.holder.update({ where: { id: m2 }, data: { pseudonymMasked: true } });
    await passage(t2.id, m2, { type: "ORIGIN" });
    const view2 = await getTokenView(t2.code);
    expect(view2!.summary!.holderName).toEqual({ masked: true });
    expect(JSON.stringify(view2)).not.toContain("LeRoiDesArnaques");
  });

  it("masks the content of a disputed passage", async () => {
    const t = await token();
    const a = await holder("A");
    const b = await holder("B");
    const p = await passage(t.id, b, { giverId: a, disputed: true });
    await story(p.id, b, "RECEIVER", "SECRET-DISPUTED-RECEIVER");
    await story(p.id, a, "GIVER", "SECRET-DISPUTED-GIVER");
    const view = await getTokenView(t.code);
    expect(view!.passages[0].disputed).toBe(true);
    expect(view!.passages[0].receiverStory).toEqual({ hidden: true, id: expect.any(String) });
    expect(view!.passages[0].giverStory).toEqual({ hidden: true, id: expect.any(String) });
    const json = JSON.stringify(view);
    expect(json).not.toContain("SECRET-DISPUTED-RECEIVER");
    expect(json).not.toContain("SECRET-DISPUTED-GIVER");
  });
});

describe.skipIf(!run)("token view with anonymous holders", () => {
  it("shows a null name for an anonymised holder, in the passage and in the summary", async () => {
    const batch = await db.batch.create({ data: { name: "view-anon-test", quantity: 0 } });
    const code = generateTokenCode();
    const t = await db.token.create({ data: { code, batchId: batch.id } });
    const h = await db.holder.create({ data: { pseudonym: null } });
    await db.passage.create({
      data: {
        tokenId: t.id,
        receiverId: h.id,
        type: "ORIGIN",
        date: new Date("2026-01-01T00:00:00Z"),
        lat: 45,
        lng: 4,
        locationPrecision: "CITY",
        locationLabel: "Lyon",
      },
    });
    try {
      const view = await getTokenView(code);
      expect(view!.passages[0].receiverName).toBeNull();
      expect(view!.summary!.holderName).toBeNull();
    } finally {
      await db.passage.deleteMany({ where: { tokenId: t.id } });
      await db.token.delete({ where: { id: t.id } });
      await db.holder.delete({ where: { id: h.id } });
      await db.batch.delete({ where: { id: batch.id } });
    }
  });
});
