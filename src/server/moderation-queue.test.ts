import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";
import { editStory, deleteStory } from "./stories";
import { availableActions, getReportRecord, listQueue, parseQueueKey, queueKey, queueSummary } from "./moderation-queue";

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("moderation queue", () => {
  const salt = Math.random().toString(36).slice(2, 10);
  const hour = 3_600_000;
  const base = Date.now() - 24 * hour;
  let batchId = "";
  let tokenId = "";
  let token2Id = "";
  let luId = "";
  let adminId = "";
  const userIds: string[] = [];
  const holderIds: string[] = [];
  let julien: { id: string };
  let leoStoryId = "";
  let ninaStoryId = "";
  let keyRa = "";
  let keyRb = "";
  let keyRd = "";

  async function mkPassage(opts: {
    tokenId?: string;
    type: "ORIGIN" | "GOOD_DEED";
    receiver: { pseudonym: string; browserToken?: string; userId?: string };
    giverId?: string;
    date?: string;
  }) {
    const h = await db.holder.create({ data: opts.receiver });
    holderIds.push(h.id);
    const p = await db.passage.create({
      data: {
        tokenId: opts.tokenId ?? tokenId,
        receiverId: h.id,
        giverId: opts.giverId,
        type: opts.type,
        date: new Date(opts.date ?? "2026-01-01T00:00:00Z"),
        lat: 45,
        lng: 4,
        locationPrecision: "CITY",
        locationLabel: "Lyon",
      },
    });
    const s = await db.story.create({
      data: { passageId: p.id, authorId: h.id, authorRole: opts.type === "ORIGIN" ? "ORIGIN" : "RECEIVER", text: `Texte de ${opts.receiver.pseudonym}`, language: "fr" },
    });
    return { holder: h, passage: p, story: s };
  }

  let n = 0;
  async function mkReport(
    p: { holder: { id: string }; passage: { id: string }; story: { id: string } },
    o: {
      reason: "CONCERNS_ME" | "INAPPROPRIATE" | "PSEUDONYM_INAPPROPRIATE" | "OTHER";
      who: string;
      at: number;
      status?: "OPEN" | "ACCEPTED" | "REJECTED";
      decisionId?: string;
      relation?: "SCAN" | "INVOLVED";
    },
  ) {
    const pseudonym = o.reason === "PSEUDONYM_INAPPROPRIATE";
    return db.report.create({
      data: {
        targetType: pseudonym ? "PSEUDONYM" : "STORY",
        targetId: pseudonym ? p.holder.id : p.story.id,
        storyId: p.story.id,
        passageId: p.passage.id,
        subjectHolderId: p.holder.id,
        reporterKey: `e:${o.who}-${salt}@x.fr`,
        deviceId: `dev-${salt}-${++n}`,
        locale: "fr",
        email: `${o.who}-${salt}@x.fr`,
        relation: o.relation ?? "SCAN",
        reason: o.reason,
        explanation: "Une explication valable",
        status: o.status ?? "OPEN",
        decisionId: o.decisionId,
        createdAt: new Date(base + o.at * hour),
      },
    });
  }

  beforeAll(async () => {
    batchId = (await db.batch.create({ data: { name: `queue-${salt}`, quantity: 0 } })).id;
    tokenId = (await db.token.create({ data: { code: generateTokenCode(), batchId } })).id;
    token2Id = (await db.token.create({ data: { code: generateTokenCode(), batchId } })).id;
    const lu = await db.user.create({ data: { email: `lu-${salt}@test.local`, passwordHash: "x", pseudonym: "Léo", locale: "fr" } });
    const admin = await db.user.create({ data: { email: `ad-${salt}@test.local`, passwordHash: "x", pseudonym: "Adm", role: "ADMIN" } });
    luId = lu.id;
    adminId = admin.id;
    userIds.push(lu.id, admin.id);

    const origin = await mkPassage({ type: "ORIGIN", receiver: { pseudonym: "Julien", browserToken: `kj-${salt}` }, date: "2026-01-01T00:00:00Z" });
    julien = origin.holder;
    const leo = await mkPassage({
      type: "GOOD_DEED",
      receiver: { pseudonym: "Léo", browserToken: `kl-${salt}`, userId: luId },
      giverId: origin.holder.id,
      date: "2026-02-01T00:00:00Z",
    });
    leoStoryId = leo.story.id;
    const nina = await mkPassage({
      type: "GOOD_DEED",
      receiver: { pseudonym: "Nina", browserToken: `kn-${salt}` },
      giverId: leo.holder.id,
      date: "2026-03-01T00:00:00Z",
    });
    ninaStoryId = nina.story.id;

    await db.story.update({ where: { id: leoStoryId }, data: { hidden: true } });
    const ra = await mkReport(leo, { reason: "CONCERNS_ME", who: "ra", at: 5, relation: "INVOLVED" });
    keyRa = queueKey("STORY", ra.targetId);
    await mkReport(nina, { reason: "INAPPROPRIATE", who: "rb", at: 2 });
    await mkReport(nina, { reason: "INAPPROPRIATE", who: "rc", at: 3 });
    keyRb = queueKey("STORY", ninaStoryId);
    await mkReport(origin, { reason: "PSEUDONYM_INAPPROPRIATE", who: "rd", at: 4 });
    keyRd = queueKey("PSEUDONYM", julien.id);

    // Rold: a rejected report by Rb's reporter on another token.
    const other = await mkPassage({ tokenId: token2Id, type: "ORIGIN", receiver: { pseudonym: "Other" } });
    await mkReport(other, { reason: "OTHER", who: "rb", at: 1, status: "REJECTED" });

    // Léo's history: a second story of the account, hidden after an accepted report.
    const decision = await db.moderationDecision.create({
      data: { adminId, action: "HIDE", targetType: "STORY", tokenCode: "x", subjectName: "Léo" },
    });
    const leo2 = await mkPassage({
      tokenId: token2Id,
      type: "GOOD_DEED",
      receiver: { pseudonym: "Léo", userId: luId },
      giverId: other.holder.id,
      date: "2026-04-01T00:00:00Z",
    });
    await mkReport(leo2, { reason: "INAPPROPRIATE", who: "old", at: 0, status: "ACCEPTED", decisionId: decision.id });
  });

  afterAll(async () => {
    await db.report.deleteMany({ where: { passage: { token: { batchId } } } });
    await db.moderationDecision.deleteMany({ where: { adminId } });
    await db.story.deleteMany({ where: { passage: { token: { batchId } } } });
    await db.passage.deleteMany({ where: { token: { batchId } } });
    await db.token.deleteMany({ where: { batchId } });
    await db.batch.delete({ where: { id: batchId } });
    await db.holder.deleteMany({ where: { id: { in: holderIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
  });

  const mine = async () => {
    const keys = [keyRa, keyRb, keyRd];
    return (await listQueue()).filter((i) => keys.includes(i.key));
  };

  it("lists hidden first, then oldest first", async () => {
    const items = await mine();
    expect(items.map((i) => i.key)).toEqual([keyRa, keyRb, keyRd]);
    expect(items[0]).toMatchObject({ hidden: true, reason: "CONCERNS_ME", count: 1, targetType: "STORY" });
    expect(items[1]).toMatchObject({ hidden: false, reason: "INAPPROPRIATE", count: 2, excerpt: { kind: "story", text: "Texte de Nina" } });
    expect(items[2]).toMatchObject({ targetType: "PSEUDONYM", excerpt: { kind: "pseudonym", text: "Julien" } });
    expect((await queueSummary()).count).toBeGreaterThanOrEqual(3);
  });

  it("computes action availability", () => {
    expect(
      availableActions({ storyExists: false, passageDisputed: true, author: { pseudonym: null, masked: false, userId: null, isAdmin: false } }),
    ).toEqual({ REJECT: true, HIDE: false, DELETE: false, MARK_DISPUTED: false, REPLACE_PSEUDONYM: false, DELETE_ACCOUNT: true });
    // Already masked: « Remplacer le pseudo » stays available, to close the report with that answer.
    expect(
      availableActions({ storyExists: true, passageDisputed: false, author: { pseudonym: "Léo", masked: true, userId: "u", isAdmin: false } }),
    ).toMatchObject({ REPLACE_PSEUDONYM: true, DELETE_ACCOUNT: true });
    expect(
      availableActions({ storyExists: true, passageDisputed: false, author: { pseudonym: "Ad", masked: false, userId: "a", isAdmin: true } }),
    ).toMatchObject({ REPLACE_PSEUDONYM: true, DELETE_ACCOUNT: false });
  });

  it("parses keys", () => {
    expect(parseQueueKey("STORY.abc")).toEqual({ targetType: "STORY", targetId: "abc" });
    expect(parseQueueKey("PHOTO.abc")).toBeNull();
    expect(parseQueueKey("STORY.")).toBeNull();
    expect(parseQueueKey(`STORY.${"a".repeat(65)}`)).toBeNull();
    expect(parseQueueKey(42)).toBeNull();
    expect(parseQueueKey("nodot")).toBeNull();
  });

  it("builds Léo's record", async () => {
    const r = (await getReportRecord(keyRa))!;
    expect(r.content).toMatchObject({ kind: "story", text: "Texte de Léo", role: "RECEIVER", versions: [] });
    expect(r.author.account?.email).toBe(`lu-${salt}@test.local`);
    expect(r.author.links).toEqual(["RECEIVER"]);
    expect(r.reports).toHaveLength(1);
    expect(r.reports[0]).toMatchObject({ relation: "INVOLVED", reporterName: null, history: { total: 0, accepted: 0, rejected: 0 } });
    expect(r.hidden).toBe(true);
    expect(r.available).toEqual({ REJECT: true, HIDE: true, DELETE: true, MARK_DISPUTED: true, REPLACE_PSEUDONYM: true, DELETE_ACCOUNT: true });
    expect(r.author.published).toBe(2);
    expect(r.author.received).toHaveLength(1);
    expect(r.author.received[0]).toMatchObject({ action: "HIDE", status: "ACCEPTED", reason: "INAPPROPRIATE" });
    expect(r.author.disputedPassages).toBe(0);
  });

  it("builds Nina's and Julien's records", async () => {
    const nina = (await getReportRecord(keyRb))!;
    expect(nina.author.links).toEqual(["RECEIVER", "CURRENT_HOLDER"]);
    expect(nina.reports).toHaveLength(2);
    expect(nina.reports.map((r) => r.email)).toEqual([`rc-${salt}@x.fr`, `rb-${salt}@x.fr`]);
    expect(nina.reports[1].history).toEqual({ total: 1, accepted: 0, rejected: 1 });
    expect(nina.reports[0].history).toEqual({ total: 0, accepted: 0, rejected: 0 });
    expect((await getReportRecord(keyRd))!.author.links).toEqual(["ORIGIN"]);
  });

  it("rejects malformed keys", async () => {
    expect(await getReportRecord("nonsense")).toBeNull();
    expect(await getReportRecord("STORY.does-not-exist")).toBeNull();
  });

  it("shows an edit made after the report", async () => {
    expect(await editStory(leoStoryId, luId, "Nouveau texte")).toMatchObject({ ok: true });
    const r = (await getReportRecord(keyRa))!;
    expect(r.content).toMatchObject({ kind: "story", text: "Nouveau texte" });
    if (r.content.kind !== "story") return;
    expect(r.content.versions).toHaveLength(1);
    expect(r.content.versions[0].text).toBe("Texte de Léo");
    expect(r.content.editedAt).not.toBeNull();
    expect((await mine()).some((i) => i.key === keyRa)).toBe(true);
  });

  it("handles a story deleted by its author", async () => {
    expect(await deleteStory(leoStoryId, luId)).toEqual({ ok: true });
    const r = (await getReportRecord(keyRa))!;
    expect(r.content).toEqual({ kind: "deleted" });
    expect(r.available).toMatchObject({ REJECT: true, HIDE: false, DELETE: false });
    expect((await mine()).find((i) => i.key === keyRa)?.excerpt).toEqual({ kind: "deleted" });
  });

  it("keeps the pseudonym replacement once masked, to confirm it", async () => {
    await db.holder.update({ where: { id: julien.id }, data: { pseudonymMasked: true } });
    const r = (await getReportRecord(keyRd))!;
    expect(r.author.masked).toBe(true);
    expect(r.available.REPLACE_PSEUDONYM).toBe(true);
    expect(r.hidden).toBe(true);
  });

  it("forbids deleting an admin account", async () => {
    const adm = await mkPassage({ tokenId: token2Id, type: "ORIGIN", receiver: { pseudonym: "Adm", userId: adminId }, date: "2026-05-01T00:00:00Z" });
    const rep = await mkReport(adm, { reason: "OTHER", who: "adm", at: 6 });
    const r = (await getReportRecord(queueKey("STORY", rep.targetId)))!;
    expect(r.available.DELETE_ACCOUNT).toBe(false);
    expect(r.available.REPLACE_PSEUDONYM).toBe(true);
  });

  it("drops a key once all its reports are rejected", async () => {
    await db.report.updateMany({ where: { targetType: "STORY", targetId: ninaStoryId }, data: { status: "REJECTED" } });
    expect(await getReportRecord(keyRb)).toBeNull();
    expect((await mine()).some((i) => i.key === keyRb)).toBe(false);
  });
});
