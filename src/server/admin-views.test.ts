import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";
import { getAdminTokenView, getAdminUser, listDecisions, searchUsers } from "./admin-views";

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("admin views", () => {
  const salt = Math.random().toString(36).slice(2, 10);
  const code = generateTokenCode();
  let batchId = "";
  let adminId = "";
  let userId = "";
  let storyId = "";
  let hiddenStoryId = "";
  let passageIds: string[] = [];
  let reportId = "";
  let userReportId = "";
  const holderIds: string[] = [];
  const decisionIds: string[] = [];

  beforeAll(async () => {
    batchId = (await db.batch.create({ data: { name: `views-${salt}`, quantity: 0 } })).id;
    const tokenId = (await db.token.create({ data: { code, batchId } })).id;
    const admin = await db.user.create({
      data: { email: `adm-${salt}@test.local`, passwordHash: "x", pseudonym: `Admin${salt}`, role: "ADMIN" },
    });
    const user = await db.user.create({
      data: { email: `Zed-${salt}@test.local`, passwordHash: "x", pseudonym: `Zebulon${salt}`, pseudonymMasked: true },
    });
    adminId = admin.id;
    userId = user.id;

    const origin = await db.holder.create({ data: { pseudonym: `Orig${salt}`, browserToken: `o-${salt}` } });
    const receiver = await db.holder.create({
      data: { pseudonym: `Zebulon${salt}`, userId, pseudonymMasked: true },
    });
    holderIds.push(origin.id, receiver.id);
    const p1 = await db.passage.create({
      data: {
        tokenId, receiverId: origin.id, type: "ORIGIN", date: new Date("2026-01-01T00:00:00Z"),
        lat: 45, lng: 4, locationPrecision: "CITY", locationLabel: "Lyon",
      },
    });
    const p2 = await db.passage.create({
      data: {
        tokenId, receiverId: receiver.id, giverId: origin.id, type: "GOOD_DEED", date: new Date("2026-02-01T00:00:00Z"),
        lat: 45, lng: 4, locationPrecision: "CITY", locationLabel: "Lyon", disputed: true,
      },
    });
    passageIds = [p1.id, p2.id];
    storyId = (
      await db.story.create({
        data: {
          passageId: p1.id, authorId: origin.id, authorRole: "ORIGIN", text: "Départ", language: "fr",
          editedAt: new Date("2026-01-05T00:00:00Z"),
          versions: { create: { text: "Ancien départ" } },
        },
      })
    ).id;
    hiddenStoryId = (
      await db.story.create({
        data: { passageId: p2.id, authorId: receiver.id, authorRole: "RECEIVER", text: `Texte caché ${salt}`, language: "fr", hidden: true },
      })
    ).id;
    reportId = (
      await db.report.create({
        data: {
          targetType: "STORY", targetId: storyId, storyId, passageId: p1.id, subjectHolderId: origin.id,
          reporterKey: `u:${userId}`, reporterUserId: userId, deviceId: `dev-${salt}-1`, locale: "fr",
          email: `r-${salt}@test.local`, relation: "SCAN", reason: "INAPPROPRIATE", explanation: "Une explication valable",
        },
      })
    ).id;
    userReportId = (
      await db.report.create({
        data: {
          targetType: "STORY", targetId: hiddenStoryId, storyId: hiddenStoryId, passageId: p2.id, subjectHolderId: receiver.id,
          reporterKey: `e:x-${salt}`, deviceId: `dev-${salt}-2`, locale: "fr",
          email: `x-${salt}@test.local`, relation: "SCAN", reason: "OTHER", explanation: "Une explication valable",
        },
      })
    ).id;
  });

  afterAll(async () => {
    await db.report.deleteMany({ where: { id: { in: [reportId, userReportId] } } });
    await db.moderationDecision.deleteMany({ where: { id: { in: decisionIds } } });
    await db.story.deleteMany({ where: { passageId: { in: passageIds } } });
    await db.passage.deleteMany({ where: { id: { in: passageIds } } });
    await db.token.deleteMany({ where: { batchId } });
    await db.batch.delete({ where: { id: batchId } });
    await db.holder.deleteMany({ where: { id: { in: holderIds } } });
    await db.user.deleteMany({ where: { id: { in: [adminId, userId] } } });
  });

  it("shows hidden text, masked originals, disputes, versions and open reports", async () => {
    const view = (await getAdminTokenView(code))!;
    expect(view.passages.map((p) => p.type)).toEqual(["GOOD_DEED", "ORIGIN"]);
    const [deed, origin] = view.passages;
    expect(deed).toMatchObject({ disputed: true, date: "2026-02-01" });
    expect(deed.receiver).toMatchObject({ pseudonym: `Zebulon${salt}`, masked: true, account: { id: userId } });
    expect(deed.giver).toMatchObject({ pseudonym: `Orig${salt}`, masked: false, account: null });
    expect(deed.stories[0]).toMatchObject({ text: `Texte caché ${salt}`, hidden: true });
    expect(origin.stories[0].versions).toHaveLength(1);
    expect(origin.stories[0].openReportKey).toBe(`STORY.${storyId}`);
    expect(deed.stories[0].openReportKey).toBe(`STORY.${hiddenStoryId}`);

    await db.report.update({ where: { id: reportId }, data: { status: "REJECTED" } });
    const after = (await getAdminTokenView(code))!;
    expect(after.passages[1].stories[0].openReportKey).toBeNull();
    expect(await getAdminTokenView("ZZZZ-ZZZZ-ZZZZ")).toBeNull();
  });

  it("searches accounts by email or pseudonym, case-insensitively, from 2 characters", async () => {
    expect(await searchUsers("a")).toEqual([]);
    expect(await searchUsers("  z ")).toEqual([]);
    expect((await searchUsers(`-${salt}@TEST`)).map((u) => u.id)).toContain(userId);
    const byPseudonym = await searchUsers(`ZEBULON${salt.toUpperCase()}`);
    expect(byPseudonym.map((u) => u.id)).toEqual([userId]);
    expect(byPseudonym[0]).toMatchObject({ role: "USER", pseudonym: `Zebulon${salt}` });
  });

  it("builds the account page", async () => {
    const user = (await getAdminUser(userId))!;
    expect(user).toMatchObject({ pseudonym: `Zebulon${salt}`, pseudonymMasked: true, role: "USER", emailVerified: false });
    // Their passage is disputed: not part of the chain, so they do not hold the token.
    expect(user.tokens).toEqual([{ code, current: false }]);
    expect(user.stories).toEqual([
      { id: hiddenStoryId, code, role: "RECEIVER", text: `Texte caché ${salt}`, hidden: true, versions: 0 },
    ]);
    expect(user.reportsFiled).toMatchObject([{ reason: "INAPPROPRIATE", status: "REJECTED", tokenCode: code }]);
    expect(user.reportsReceived).toMatchObject([
      { reason: "OTHER", status: "OPEN", tokenCode: code, key: `STORY.${hiddenStoryId}` },
    ]);
    expect(await getAdminUser("nope")).toBeNull();
  });

  it("lists decisions newest first, paged", async () => {
    // Far-future dates make these the newest rows whatever else is in the shared database.
    for (const [i, action] of (["HIDE", "RESTORE", "REJECT"] as const).entries()) {
      const d = await db.moderationDecision.create({
        data: { adminId, action, tokenCode: code, comment: `c${i}`, createdAt: new Date(Date.UTC(2999, 0, 1 + i)) },
      });
      decisionIds.push(d.id);
    }
    const first = await listDecisions(1, 2);
    expect(first.rows).toHaveLength(2);
    expect(first.hasMore).toBe(true);
    expect(first.rows.map((r) => r.id)).toEqual([decisionIds[2], decisionIds[1]]);
    expect(first.rows[0]).toMatchObject({ adminName: `Admin${salt}`, action: "REJECT", tokenCode: code, reportCount: 0, comment: "c2" });
    const second = await listDecisions(2, 2);
    expect(second.rows[0].id).toBe(decisionIds[0]);
    expect((await listDecisions(0, 2)).rows.map((r) => r.id)).toEqual(first.rows.map((r) => r.id));
    expect((await listDecisions(1.5, 2)).rows.map((r) => r.id)).toEqual(first.rows.map((r) => r.id));
  });
});
