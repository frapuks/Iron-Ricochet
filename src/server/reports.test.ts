import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";
import { fileReport } from "./reports";
import type { ReportData } from "@/lib/report-input";
import type { ViewerIdentity } from "./viewer-identity";

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("fileReport", () => {
  const salt = Math.random().toString(36).slice(2, 10);
  const keyJ = `kj-${salt}`;
  const keyL = `kl-${salt}`;
  const keyN = `kn-${salt}`;
  let batchId = "";
  let tokenId = "";
  let luId = "";
  const luEmail = `lu-${salt}@test.local`;
  const userIds: string[] = [];
  const holderIds: string[] = [];
  let originStoryId = "";
  let leoStoryId = "";
  let giverStoryId = "";
  let ninaStoryId = "";
  let ninaPassageId = "";
  let ninaHolderId = "";
  let counter = 0;

  const outsider = (): { identity: ViewerIdentity; userEmail: null; deviceId: string; locale: "en" } => ({
    identity: { keyHash: `fresh-${salt}-${++counter}`, user: null },
    userEmail: null,
    deviceId: `dev-${salt}-${counter}`,
    locale: "en",
  });
  const mail = (tag: string) => `${tag}-${salt}@x.fr`;
  const input = (storyId: string, tag: string, reason: ReportData["reason"] = "INAPPROPRIATE") => ({
    storyId,
    reason,
    explanation: "Une explication valable",
    email: mail(tag),
  });

  async function mkPassage(opts: {
    type: "ORIGIN" | "GOOD_DEED";
    receiver: { pseudonym: string; browserToken?: string; userId?: string };
    giverId?: string;
    disputed?: boolean;
    chain?: boolean;
    story?: { role: "ORIGIN" | "RECEIVER" | "GIVER"; hidden?: boolean };
  }) {
    const h = await db.holder.create({ data: opts.receiver });
    holderIds.push(h.id);
    const p = await db.passage.create({
      data: {
        tokenId,
        receiverId: h.id,
        giverId: opts.giverId,
        type: opts.type,
        // Extra fixtures are older than the chain, so the chain keeps its current holder.
        date: new Date(opts.chain ? "2026-01-01T00:00:00Z" : "2025-01-01T00:00:00Z"),
        lat: 45,
        lng: 4,
        locationPrecision: "CITY",
        locationLabel: "Lyon",
        disputed: opts.disputed ?? false,
      },
    });
    const s = opts.story
      ? await db.story.create({
          data: { passageId: p.id, authorId: h.id, authorRole: opts.story.role, text: "t", language: "fr", hidden: opts.story.hidden ?? false },
        })
      : null;
    return { holder: h, passage: p, story: s };
  }

  beforeAll(async () => {
    batchId = (await db.batch.create({ data: { name: `reports-${salt}`, quantity: 0 } })).id;
    tokenId = (await db.token.create({ data: { code: generateTokenCode(), batchId } })).id;
    const lu = await db.user.create({ data: { email: luEmail, passwordHash: "x", pseudonym: "Léo", locale: "fr" } });
    luId = lu.id;
    userIds.push(lu.id);

    const origin = await mkPassage({ type: "ORIGIN", chain: true, receiver: { pseudonym: "Julien", browserToken: keyJ }, story: { role: "ORIGIN" } });
    originStoryId = origin.story!.id;
    const leo = await mkPassage({
      type: "GOOD_DEED",
      chain: true,
      receiver: { pseudonym: "Léo", browserToken: keyL, userId: luId },
      giverId: origin.holder.id,
      story: { role: "RECEIVER" },
    });
    leoStoryId = leo.story!.id;
    giverStoryId = (
      await db.story.create({
        data: { passageId: leo.passage.id, authorId: origin.holder.id, authorRole: "GIVER", text: "g", language: "fr" },
      })
    ).id;
    const nina = await mkPassage({
      type: "GOOD_DEED",
      chain: true,
      receiver: { pseudonym: "Nina", browserToken: keyN },
      giverId: leo.holder.id,
      story: { role: "RECEIVER" },
    });
    ninaStoryId = nina.story!.id;
    ninaPassageId = nina.passage.id;
    ninaHolderId = nina.holder.id;
  });

  afterAll(async () => {
    await db.report.deleteMany({ where: { passage: { token: { batchId } } } });
    await db.story.deleteMany({ where: { passage: { token: { batchId } } } });
    await db.passage.deleteMany({ where: { token: { batchId } } });
    await db.token.deleteMany({ where: { batchId } });
    await db.batch.delete({ where: { id: batchId } });
    await db.holder.deleteMany({ where: { id: { in: holderIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("concerns me", async () => {
    const e = `bob-${salt}@mail.fr`;
    const r = await fileReport({ storyId: leoStoryId, reason: "CONCERNS_ME", explanation: "x".repeat(12), email: e }, outsider());
    expect(r).toMatchObject({ ok: true, hidden: true });
    if (!r.ok) return;
    const row = await db.report.findFirstOrThrow({ where: { reporterKey: `e:${e}` } });
    expect(row).toMatchObject({ email: e, relation: "SCAN", locale: "en", targetType: "STORY", targetId: leoStoryId, status: "OPEN" });
    expect(row.passageId).toBeTruthy();
    expect(row.subjectHolderId).toBeTruthy();
    expect((await db.story.findUniqueOrThrow({ where: { id: leoStoryId } })).hidden).toBe(true);
    expect(r.mails).toHaveLength(1);
    expect(r.mails[0].to).toBe(luEmail);
    expect(r.mails[0].subject).toBe("Ton récit a été masqué");
    expect(await db.notification.findMany({ where: { userId: luId } })).toMatchObject([
      { type: "STORY_HIDDEN", targetType: "passage", read: false },
    ]);
  });

  it("greets a masked author without the pseudonym", async () => {
    const masked = await db.user.create({
      data: { email: `mk-${salt}@test.local`, passwordHash: "x", pseudonym: `BadName${salt}`, pseudonymMasked: true, locale: "fr" },
    });
    userIds.push(masked.id);
    const f = await mkPassage({ type: "ORIGIN", receiver: { pseudonym: `BadName${salt}`, userId: masked.id }, story: { role: "ORIGIN" } });
    const r = await fileReport(input(f.story!.id, "mk", "CONCERNS_ME"), outsider());
    expect(r).toMatchObject({ ok: true, hidden: true });
    if (!r.ok) return;
    expect(r.mails[0].to).toBe(masked.email);
    expect(r.mails[0].text).toMatch(/^Bonjour,/);
    expect(r.mails[0].text + r.mails[0].html).not.toContain(`BadName${salt}`);
  });

  it("keeps working when more people report at once than the pool has connections", async () => {
    const f = await mkPassage({ type: "ORIGIN", receiver: { pseudonym: "Busy" }, story: { role: "ORIGIN" } });
    // pg-pool holds 10 connections: each transaction must only use its own one.
    const results = await Promise.all(
      Array.from({ length: 14 }, (_, i) => fileReport(input(f.story!.id, `pool${i}`, "OTHER"), outsider())),
    );
    expect(results.every((r) => r.ok)).toBe(true);
  }, 20_000);

  it("hides without a mail when the author has no account", async () => {
    const r = await fileReport(input(ninaStoryId, "nina", "CONCERNS_ME"), outsider());
    expect(r).toEqual({ ok: true, hidden: true, mails: [] });
    await db.story.update({ where: { id: ninaStoryId }, data: { hidden: false } });
  });

  it("hides at three different people, not for the same one twice", async () => {
    expect(await fileReport(input(originStoryId, "a"), outsider())).toMatchObject({ ok: true, hidden: false });
    expect(await fileReport(input(originStoryId, "b"), outsider())).toMatchObject({ ok: true, hidden: false });
    expect(await fileReport(input(originStoryId, "a"), outsider())).toEqual({ ok: false, reason: "already" });
    expect(await fileReport(input(originStoryId, "A"), outsider())).toEqual({ ok: false, reason: "already" });
    expect(await fileReport(input(originStoryId, "c"), outsider())).toMatchObject({ ok: true, hidden: true });
  });

  it("does not count rejected reports", async () => {
    const f = await mkPassage({ type: "ORIGIN", receiver: { pseudonym: "R" }, story: { role: "ORIGIN" } });
    for (const k of ["r1", "r2"]) {
      await db.report.create({
        data: {
          targetType: "STORY", targetId: f.story!.id, storyId: f.story!.id, passageId: f.passage.id, subjectHolderId: f.holder.id,
          reporterKey: `e:${mail(k)}`, deviceId: `old-${salt}`, locale: "fr", email: mail(k), relation: "SCAN",
          reason: "INAPPROPRIATE", explanation: "x", status: "REJECTED",
        },
      });
    }
    expect(await fileReport(input(f.story!.id, "r3"), outsider())).toMatchObject({ ok: true, hidden: false });
  });

  it("serialises concurrent reports: one hide, one mail", async () => {
    const f = await mkPassage({
      type: "ORIGIN",
      receiver: { pseudonym: "Acc", userId: luId },
      story: { role: "ORIGIN" },
    });
    const results = await Promise.all(["c1", "c2", "c3"].map((t) => fileReport(input(f.story!.id, t), outsider())));
    const oks = results.filter((r) => r.ok);
    expect(oks).toHaveLength(3);
    expect(oks.filter((r) => r.ok && r.hidden)).toHaveLength(1);
    expect(oks.reduce((n, r) => n + (r.ok ? r.mails.length : 0), 0)).toBe(1);
  });

  it("serialises the same person filing twice at once", async () => {
    const f = await mkPassage({ type: "ORIGIN", receiver: { pseudonym: "Dup" }, story: { role: "ORIGIN" } });
    const results = await Promise.all([
      fileReport(input(f.story!.id, "dup"), outsider()),
      fileReport(input(f.story!.id, "dup"), outsider()),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.reason === "already")).toHaveLength(1);
  });

  it("asks for an email when logged out", async () => {
    expect(await fileReport({ storyId: ninaStoryId, reason: "OTHER", explanation: "x".repeat(12) }, outsider())).toEqual({
      ok: false,
      reason: "emailRequired",
    });
    expect(await fileReport({ storyId: ninaStoryId, reason: "OTHER", explanation: "x".repeat(12), email: "" }, outsider())).toEqual({
      ok: false,
      reason: "emailRequired",
    });
  });

  it("uses the account when logged in", async () => {
    const r = await fileReport(
      { storyId: ninaStoryId, reason: "OTHER", explanation: "x".repeat(12) },
      { identity: { keyHash: null, user: { id: luId, pseudonym: "Léo", pseudonymMasked: false } }, userEmail: luEmail, deviceId: `dev-${salt}`, locale: "fr" },
    );
    expect(r).toMatchObject({ ok: true, hidden: false });
    const row = await db.report.findFirstOrThrow({ where: { reporterKey: `u:${luId}`, storyId: ninaStoryId } });
    expect(row).toMatchObject({ email: luEmail, reporterUserId: luId, relation: "INVOLVED" });
  });

  it("computes the reporter relation", async () => {
    await db.story.update({ where: { id: originStoryId }, data: { hidden: false } });
    const rel = async (identity: ViewerIdentity, storyId: string, tag: string) => {
      const r = await fileReport(input(storyId, tag, "OTHER"), { ...outsider(), identity });
      expect(r.ok).toBe(true);
      return (await db.report.findFirstOrThrow({ where: { reporterKey: `e:${mail(tag)}` } })).relation;
    };
    expect(await rel({ keyHash: keyJ, user: null }, giverStoryId, "rj")).toBe("INVOLVED");
    expect(await rel({ keyHash: keyN, user: null }, originStoryId, "rn")).toBe("CURRENT_HOLDER");
    expect(await rel({ keyHash: null, user: { id: luId, pseudonym: "Léo", pseudonymMasked: false } }, originStoryId, "rl")).toBe("FORMER_HOLDER");
  });

  it("maps reasons to targets", async () => {
    await fileReport(input(ninaStoryId, "t1", "ABUSIVE_CLAIM"), outsider());
    expect(await db.report.findFirstOrThrow({ where: { reporterKey: `e:${mail("t1")}` } })).toMatchObject({
      targetType: "PASSAGE",
      targetId: ninaPassageId,
    });
    expect(await fileReport(input(giverStoryId, "t2", "ABUSIVE_CLAIM"), outsider())).toEqual({ ok: false, reason: "notAllowed" });
    await fileReport(input(ninaStoryId, "t3", "PSEUDONYM_INAPPROPRIATE"), outsider());
    expect(await db.report.findFirstOrThrow({ where: { reporterKey: `e:${mail("t3")}` } })).toMatchObject({
      targetType: "PSEUDONYM",
      targetId: ninaHolderId,
    });
  });

  it("refuses hidden, disputed and unknown targets", async () => {
    const h = await mkPassage({ type: "ORIGIN", receiver: { pseudonym: "H" }, story: { role: "ORIGIN", hidden: true } });
    const d = await mkPassage({ type: "ORIGIN", receiver: { pseudonym: "D" }, disputed: true, story: { role: "ORIGIN" } });
    for (const id of [h.story!.id, d.story!.id, "nope"]) {
      expect(await fileReport(input(id, "nf"), outsider())).toEqual({ ok: false, reason: "notFound" });
    }
  });

  async function seed(n: number, key: (i: number) => string, device: (i: number) => string, at: (i: number) => Date) {
    const f = await mkPassage({ type: "ORIGIN", receiver: { pseudonym: "Seed" }, story: { role: "ORIGIN" } });
    for (let i = 0; i < n; i++) {
      await db.report.create({
        data: {
          targetType: "STORY", targetId: f.story!.id, storyId: f.story!.id, passageId: f.passage.id, subjectHolderId: f.holder.id,
          reporterKey: key(i), deviceId: device(i), locale: "fr", email: "s@x.fr", relation: "SCAN",
          reason: "OTHER", explanation: "x", status: "REJECTED", createdAt: at(i),
        },
      });
    }
  }

  it("limits a person to 5 per rolling 24 h", async () => {
    const now = new Date("2026-12-14T12:00:00Z");
    const tag = `lim${salt}`;
    await seed(5, () => `e:${mail(tag)}`, (i) => `pd-${salt}-${i}`, () => new Date(now.getTime() - 3_600_000));
    expect(await fileReport(input(ninaStoryId, tag, "OTHER"), outsider(), now)).toEqual({ ok: false, reason: "limit" });

    const tag2 = `lim2${salt}`;
    await seed(
      5,
      () => `e:${mail(tag2)}`,
      (i) => `pd2-${salt}-${i}`,
      (i) => new Date(now.getTime() - (i === 0 ? 86_400_000 + 1 : 3_600_000)),
    );
    expect(await fileReport(input(ninaStoryId, tag2, "OTHER"), outsider(), now)).toMatchObject({ ok: true });
  });

  it("limits a device to 10, with null counting as anonymous", async () => {
    const now = new Date("2026-12-14T12:00:00Z");
    const dev = `devlim-${salt}`;
    await seed(10, (i) => `e:dl${i}-${salt}@x.fr`, () => dev, () => new Date(now.getTime() - 60_000));
    const ctx = { ...outsider(), deviceId: dev };
    expect(await fileReport(input(ninaStoryId, "dl-new", "OTHER"), ctx, now)).toEqual({ ok: false, reason: "limit" });

    // "anonymous" is shared: seed the 10 under it with a far-future clock so other tests are untouched.
    const future = new Date("2040-01-01T12:00:00Z");
    await seed(10, (i) => `e:an${i}-${salt}@x.fr`, () => "anonymous", () => new Date(future.getTime() - 60_000));
    const anon = { ...outsider(), deviceId: null };
    expect(await fileReport(input(ninaStoryId, "an-new", "OTHER"), anon, future)).toEqual({ ok: false, reason: "limit" });
  });
});
