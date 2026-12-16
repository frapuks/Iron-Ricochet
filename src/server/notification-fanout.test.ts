import "dotenv/config";
import { createHash } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";

const getAppUrl = vi.hoisted(() => vi.fn(() => "https://ricochet.test"));
vi.mock("@/lib/app-url", () => ({ getAppUrl }));

import { buildPushPayload, planGiverVersion, planNewPassage, type FanoutPlan } from "./notification-fanout";

const run = Boolean(process.env.DATABASE_URL);
const VAPID = { VAPID_PUBLIC_KEY: "pub", VAPID_PRIVATE_KEY: "priv", VAPID_SUBJECT: "mailto:a@b.test" } as const;

describe.skipIf(!run)("notification fan-out", () => {
  const salt = Math.random().toString(36).slice(2, 10);
  // Salted, like every row of the shared dev database: a sha256 hex, as Holder.browserToken stores.
  const key = (c: string) => createHash("sha256").update(`${c}-${salt}`).digest("hex");
  const kA = key("a");
  let batchId = "";
  const tokenIds: string[] = [];
  const userIds: string[] = [];
  const holderIds: string[] = [];
  const saved: Record<string, string | undefined> = {};

  // Token 1, as in the brief.
  let code = "";
  let tokenId = "";
  let A = "";
  let B = "";
  let X = "";
  let aKey = "";
  const P: Record<"p1" | "p2" | "p3" | "p4" | "p5", string> = { p1: "", p2: "", p3: "", p4: "", p5: "" };
  const pseudonyms = { A: `Alba-${salt}`, B: `Basile-${salt}`, X: `Xenia-${salt}`, nina: `Nina-${salt}` };

  // Token 2: same-browser exclusion and deleted accounts.
  let code2 = "";
  let token2Id = "";
  let D = "";
  let q3 = "";

  async function mkUser(tag: string, pseudonym: string, data: { emailVerified?: boolean; deletedAt?: Date } = {}) {
    const u = await db.user.create({
      data: { email: `fan-${tag}-${salt}@test.local`, passwordHash: "x", pseudonym, ...data },
    });
    userIds.push(u.id);
    return u.id;
  }

  async function mkPassage(
    tid: string,
    holder: { userId?: string | null; pseudonym: string; browserToken?: string },
    opts: { giverId?: string; city?: string; date: string; story?: string },
  ) {
    const h = await db.holder.create({
      data: { userId: holder.userId ?? null, pseudonym: holder.pseudonym, browserToken: holder.browserToken ?? null },
    });
    holderIds.push(h.id);
    const passage = await db.passage.create({
      data: {
        tokenId: tid,
        receiverId: h.id,
        giverId: opts.giverId ?? null,
        type: opts.giverId ? "GOOD_DEED" : "ORIGIN",
        date: new Date(`${opts.date}T00:00:00Z`),
        lat: 48,
        lng: 7,
        locationPrecision: "CITY",
        locationLabel: opts.city ?? "Strasbourg",
      },
    });
    if (opts.story) {
      await db.story.create({
        data: { passageId: passage.id, authorId: h.id, authorRole: "RECEIVER", text: opts.story, language: "fr" },
      });
    }
    return { passageId: passage.id, holderId: h.id };
  }

  beforeAll(async () => {
    batchId = (await db.batch.create({ data: { name: `fanout-${salt}`, quantity: 0 } })).id;
    code = generateTokenCode();
    tokenId = (await db.token.create({ data: { code, batchId } })).id;
    tokenIds.push(tokenId);

    A = await mkUser("a", pseudonyms.A, { emailVerified: true });
    B = await mkUser("b", pseudonyms.B, { emailVerified: false });
    X = await mkUser("x", pseudonyms.X, { emailVerified: true });

    const p1 = await mkPassage(tokenId, { userId: A, pseudonym: pseudonyms.A, browserToken: kA }, { date: "2026-01-01" });
    const p2 = await mkPassage(tokenId, { userId: B, pseudonym: pseudonyms.B }, { date: "2026-02-01", giverId: p1.holderId });
    const p3 = await mkPassage(tokenId, { userId: A, pseudonym: pseudonyms.A }, { date: "2026-03-01", giverId: p2.holderId });
    const p4 = await mkPassage(tokenId, { pseudonym: pseudonyms.nina }, { date: "2026-04-01", giverId: p3.holderId });
    const p5 = await mkPassage(
      tokenId,
      { userId: X, pseudonym: pseudonyms.X },
      { date: "2026-05-01", giverId: p4.holderId, city: "Colmar", story: "TEXTE-SECRET" },
    );
    Object.assign(P, { p1: p1.passageId, p2: p2.passageId, p3: p3.passageId, p4: p4.passageId, p5: p5.passageId });

    aKey = `key-a-${salt}`;
    await db.tokenSubscription.create({ data: { userId: A, tokenId, push: true, email: true, unsubscribeKey: aKey } });
    await db.tokenSubscription.create({ data: { userId: B, tokenId, push: false, email: true, unsubscribeKey: `key-b-${salt}` } });
    // X follows too: still nothing, the new receiver is never notified.
    await db.tokenSubscription.create({ data: { userId: X, tokenId, push: true, email: true, unsubscribeKey: `key-x-${salt}` } });
    await db.pushSubscription.create({
      data: { userId: A, endpoint: `https://fcm.googleapis.com/fcm/send/${salt}-a`, p256dh: "p", auth: "a" },
    });
    await db.pushSubscription.create({
      data: { userId: X, endpoint: `https://fcm.googleapis.com/fcm/send/${salt}-x`, p256dh: "p", auth: "a" },
    });

    code2 = generateTokenCode();
    token2Id = (await db.token.create({ data: { code: code2, batchId } })).id;
    tokenIds.push(token2Id);
    D = await mkUser("d", `Deleted-${salt}`, { emailVerified: true, deletedAt: new Date() });
    const q1 = await mkPassage(token2Id, { userId: A, pseudonym: pseudonyms.A, browserToken: kA }, { date: "2026-01-01" });
    const q2 = await mkPassage(token2Id, { userId: B, pseudonym: pseudonyms.B, browserToken: key("b") }, {
      date: "2026-02-01",
      giverId: q1.holderId,
    });
    const qd = await mkPassage(token2Id, { userId: D, pseudonym: `Deleted-${salt}` }, { date: "2026-03-01", giverId: q2.holderId });
    // Logged out, on A's browser.
    q3 = (await mkPassage(token2Id, { pseudonym: `Anon-${salt}`, browserToken: kA }, { date: "2026-04-01", giverId: qd.holderId }))
      .passageId;
  });

  beforeEach(() => {
    for (const [k, v] of Object.entries(VAPID)) {
      saved[k] = process.env[k];
      process.env[k] = v;
    }
  });

  afterEach(() => {
    for (const k of Object.keys(VAPID)) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  afterAll(async () => {
    await db.tokenSubscription.deleteMany({ where: { tokenId: { in: tokenIds } } });
    await db.story.deleteMany({ where: { passage: { tokenId: { in: tokenIds } } } });
    await db.passage.deleteMany({ where: { tokenId: { in: tokenIds } } });
    await db.holder.deleteMany({ where: { id: { in: holderIds } } });
    await db.token.deleteMany({ where: { id: { in: tokenIds } } });
    await db.batch.delete({ where: { id: batchId } });
    // Push devices cascade with their user.
    await db.user.deleteMany({ where: { id: { in: userIds } } });
  });

  const rowsFor = (plan: FanoutPlan, userId: string) => plan.notifications.filter((n) => n.userId === userId);

  it("plans a centre row per follower, a push per device and a mail per verified subscriber", async () => {
    const plan = await planNewPassage(P.p5);

    expect(rowsFor(plan, A)).toEqual([{ userId: A, type: "NEW_PASSAGE", targetType: "passage", targetId: P.p5 }]);
    expect(rowsFor(plan, B)).toEqual([{ userId: B, type: "NEW_PASSAGE", targetType: "passage", targetId: P.p5 }]);
    expect(rowsFor(plan, X)).toEqual([]);
    expect(plan.notifications).toHaveLength(2);

    expect(plan.pushes).toHaveLength(1);
    expect(plan.pushes[0].device.endpoint).toBe(`https://fcm.googleapis.com/fcm/send/${salt}-a`);
    expect(plan.pushes[0].payload).toEqual({
      title: "Ricochet",
      body: `Ton jeton ${code} vient d’arriver à Colmar.`,
      url: `/j/${code}`,
      tag: `token-${code}`,
    });

    expect(plan.mails).toHaveLength(1);
    const [mail] = plan.mails;
    expect(mail.to).toBe(`fan-a-${salt}@test.local`);
    expect(mail.subject).toBe(`Ton jeton ${code} vient d’arriver à Colmar`);
    expect(mail.text).toContain(`https://ricochet.test/j/${code}`);
    expect(mail.text).toContain(`https://ricochet.test/unsubscribe/${aKey}`);
    expect(mail.text).not.toContain("scan=1");
    expect(mail.html).not.toContain("scan=1");

    const json = JSON.stringify(plan);
    expect(json).not.toContain("TEXTE-SECRET");
    for (const other of [pseudonyms.B, pseudonyms.X, pseudonyms.nina]) expect(json).not.toContain(other);
    // The recipient's own pseudonym only greets them: never in the centre rows or the push.
    expect(JSON.stringify({ n: plan.notifications, p: plan.pushes })).not.toContain(pseudonyms.A);
    expect(mail.text.split("\n\n")[0]).toBe(`Bonjour ${pseudonyms.A},`);
    expect(mail.text.split(pseudonyms.A)).toHaveLength(2);
  });

  it("gives a centre row to the giver of the new passage when they have an account (R1)", async () => {
    // P4: A (holder of P3) gave the token to Nina, who has no account.
    const plan = await planNewPassage(P.p4);
    expect(rowsFor(plan, A)).toEqual([{ userId: A, type: "NEW_PASSAGE", targetType: "passage", targetId: P.p4 }]);
  });

  it("keeps the centre rows and the pushes when an email cannot be built", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    getAppUrl.mockImplementationOnce(() => {
      throw new Error("APP_URL is not set");
    });
    try {
      const plan = await planNewPassage(P.p5);
      expect(plan.notifications.map((n) => n.userId).sort()).toEqual([A, B].sort());
      expect(plan.pushes).toHaveLength(1);
      expect(plan.mails).toEqual([]);
      expect(error).toHaveBeenCalledWith("[notify] mail not built:", "APP_URL is not set");
    } finally {
      error.mockRestore();
    }
  });

  it("greets without a name when the recipient's pseudonym is masked", async () => {
    await db.user.update({ where: { id: A }, data: { pseudonymMasked: true } });
    try {
      const plan = await planNewPassage(P.p5);
      expect(plan.mails[0].text.startsWith("Bonjour,")).toBe(true);
      expect(JSON.stringify(plan)).not.toContain(pseudonyms.A);
    } finally {
      await db.user.update({ where: { id: A }, data: { pseudonymMasked: false } });
    }
  });

  it("keeps the centre row but sends no push and no mail while the global alerts switch is off", async () => {
    await db.user.update({ where: { id: A }, data: { alertsEnabled: false } });
    try {
      const plan = await planNewPassage(P.p5);
      expect(rowsFor(plan, A)).toEqual([{ userId: A, type: "NEW_PASSAGE", targetType: "passage", targetId: P.p5 }]);
      expect(plan.pushes).toEqual([]);
      expect(plan.mails).toEqual([]);
    } finally {
      await db.user.update({ where: { id: A }, data: { alertsEnabled: true } });
    }
  });

  it("writes the push and the mail in the recipient's locale", async () => {
    await db.user.update({ where: { id: A }, data: { locale: "en" } });
    try {
      const plan = await planNewPassage(P.p5);
      expect(plan.pushes[0].payload.body).toBe(`Your token ${code} just arrived in Colmar.`);
      expect(plan.mails[0].subject).toBe(`Your token ${code} just arrived in Colmar`);
    } finally {
      await db.user.update({ where: { id: A }, data: { locale: "fr" } });
    }
  });

  it("skips push without VAPID configuration and keeps the rest", async () => {
    const withPush = await planNewPassage(P.p5);
    for (const k of Object.keys(VAPID)) delete process.env[k];
    const plan = await planNewPassage(P.p5);
    expect(plan.pushes).toEqual([]);
    expect(plan.notifications).toEqual(withPush.notifications);
    expect(plan.mails).toHaveLength(1);
  });

  it("never notifies an account sharing the browser of a logged-out new receiver, nor a deleted account", async () => {
    const plan = await planNewPassage(q3);
    expect(rowsFor(plan, A)).toEqual([]);
    expect(rowsFor(plan, D)).toEqual([]);
    expect(rowsFor(plan, B)).toEqual([{ userId: B, type: "NEW_PASSAGE", targetType: "passage", targetId: q3 }]);
    expect(plan.notifications).toHaveLength(1);
  });

  it("plans nothing for an unknown passage", async () => {
    expect(await planNewPassage(`missing-${salt}`)).toEqual({ notifications: [], pushes: [], mails: [] });
    expect(await planGiverVersion(`missing-${salt}`)).toEqual({ notifications: [], pushes: [], mails: [] });
  });

  it("tells the receiver that the giver added their version, by their switches", async () => {
    const toB = await planGiverVersion(P.p2);
    expect(toB).toEqual({
      notifications: [{ userId: B, type: "GIVER_VERSION", targetType: "passage", targetId: P.p2 }],
      pushes: [],
      mails: [],
    });

    const toA = await planGiverVersion(P.p3);
    expect(toA.notifications).toEqual([{ userId: A, type: "GIVER_VERSION", targetType: "passage", targetId: P.p3 }]);
    expect(toA.pushes.map((p) => p.payload)).toEqual([
      {
        title: "Ricochet",
        body: `La personne qui t’a donné le jeton ${code} a ajouté sa version.`,
        url: `/j/${code}`,
        tag: `token-${code}`,
      },
    ]);
    expect(toA.mails).toHaveLength(1);
    expect(toA.mails[0].subject).toBe("Une nouvelle version de ton passage");
    expect(toA.mails[0].text).toContain(`https://ricochet.test/j/${code}`);
    expect(toA.mails[0].text).toContain(`https://ricochet.test/unsubscribe/${aKey}`);
    expect(JSON.stringify(toA)).not.toContain(pseudonyms.B);
  });

  it("plans nothing for a giver version on a passage received without an account", async () => {
    expect(await planGiverVersion(P.p4)).toEqual({ notifications: [], pushes: [], mails: [] });
  });

  it("never tells an account about its own giver version", async () => {
    const t = generateTokenCode();
    const tid = (await db.token.create({ data: { code: t, batchId } })).id;
    tokenIds.push(tid);
    const g = await mkPassage(tid, { userId: A, pseudonym: pseudonyms.A }, { date: "2026-01-01" });
    const self = await mkPassage(tid, { userId: A, pseudonym: pseudonyms.A }, { date: "2026-02-01", giverId: g.holderId });
    expect(await planGiverVersion(self.passageId)).toEqual({ notifications: [], pushes: [], mails: [] });
  });

  it("builds a push payload without a city for the giver version", async () => {
    expect(await buildPushPayload("giverVersion", "en", "4F7K-2QXM-H8TB")).toEqual({
      title: "Ricochet",
      body: "The person who gave you the token 4F7K-2QXM-H8TB added their version.",
      url: "/j/4F7K-2QXM-H8TB",
      tag: "token-4F7K-2QXM-H8TB",
    });
  });
});
