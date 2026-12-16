import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";
import type { ReportData } from "@/lib/report-input";
import { decideDirect, decideReport, deleteUserByAdmin } from "./moderation";
import { queueKey } from "./moderation-queue";
import { fileReport } from "./reports";
import { deleteStory } from "./stories";
import { getTokenView } from "./token-view";

vi.mock("@/lib/app-url", () => ({ getAppUrl: () => "https://ricochet.test" }));

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("moderation decisions", () => {
  const salt = Math.random().toString(36).slice(2, 10);
  let batchId = "";
  const userIds: string[] = [];
  const holderIds: string[] = [];
  let a1 = "";
  let a2 = "";
  let counter = 0;

  async function mkUser(tag: string, pseudonym: string, role: "USER" | "ADMIN" = "USER") {
    const u = await db.user.create({
      data: { email: `${tag}-${salt}@test.local`, passwordHash: "x", pseudonym, role, locale: "fr" },
    });
    userIds.push(u.id);
    return u;
  }

  /** A token whose single ORIGIN passage belongs to a new holder, with its story. */
  async function soloToken(holder: { pseudonym: string; browserToken?: string; userId?: string }) {
    const code = generateTokenCode();
    const token = await db.token.create({ data: { code, batchId } });
    const h = await db.holder.create({ data: holder });
    holderIds.push(h.id);
    const p = await db.passage.create({
      data: { tokenId: token.id, receiverId: h.id, type: "ORIGIN", date: new Date("2026-01-01"), lat: 45, lng: 4, locationPrecision: "CITY", locationLabel: "Lyon" },
    });
    const s = await db.story.create({ data: { passageId: p.id, authorId: h.id, authorRole: "ORIGIN", text: `Texte de ${holder.pseudonym}`, language: "fr" } });
    return { code, holder: h, passage: p, story: s };
  }

  /** The Task 5 token: Julien (origin, no account) → Léo (account) → Nina. Julien also wrote a giver note for Léo. */
  async function chain(tag: string, opts: { ninaAccount?: boolean } = {}) {
    const code = generateTokenCode();
    const token = await db.token.create({ data: { code, batchId } });
    const leoUser = await mkUser(`leo-${tag}`, "Léo");
    const ninaUser = opts.ninaAccount ? await mkUser(`nina-${tag}`, "Nina") : null;
    const julienKey = `kj-${tag}-${salt}`;
    const mk = async (
      receiver: { pseudonym: string; browserToken?: string; userId?: string },
      type: "ORIGIN" | "GOOD_DEED",
      date: string,
      giverId?: string,
    ) => {
      const h = await db.holder.create({ data: receiver });
      holderIds.push(h.id);
      const p = await db.passage.create({
        data: { tokenId: token.id, receiverId: h.id, giverId, type, date: new Date(date), lat: 45, lng: 4, locationPrecision: "CITY", locationLabel: "Lyon" },
      });
      const s = await db.story.create({
        data: { passageId: p.id, authorId: h.id, authorRole: type === "ORIGIN" ? "ORIGIN" : "RECEIVER", text: `Texte de ${receiver.pseudonym}`, language: "fr" },
      });
      return { holder: h, passage: p, story: s };
    };
    const julien = await mk({ pseudonym: "Julien", browserToken: julienKey }, "ORIGIN", "2026-01-01");
    const leo = await mk({ pseudonym: "Léo", browserToken: `kl-${tag}-${salt}`, userId: leoUser.id }, "GOOD_DEED", "2026-02-01", julien.holder.id);
    const giverNote = await db.story.create({
      data: { passageId: leo.passage.id, authorId: julien.holder.id, authorRole: "GIVER", text: "Mot de Julien", language: "fr" },
    });
    const nina = await mk(
      { pseudonym: "Nina", browserToken: `kn-${tag}-${salt}`, ...(ninaUser ? { userId: ninaUser.id } : {}) },
      "GOOD_DEED",
      "2026-03-01",
      leo.holder.id,
    );
    return { code, tokenId: token.id, julienKey, julien, leo, leoUser, giverNote, nina, ninaUser };
  }

  const reporter = (locale: "fr" | "en" = "fr") => {
    counter += 1;
    return {
      email: `r${counter}-${salt}@x.fr`,
      ctx: { identity: { keyHash: `fresh-${salt}-${counter}`, user: null }, userEmail: null, deviceId: `dev-${salt}-${counter}`, locale },
    };
  };

  /** Files a report through the real path (limits, automatic hiding) and returns its queue key. */
  async function report(storyId: string, reason: ReportData["reason"], locale: "fr" | "en" = "fr") {
    const r = reporter(locale);
    const result = await fileReport({ storyId, reason, explanation: "Une explication valable", email: r.email }, r.ctx);
    expect(result.ok).toBe(true);
    const row = await db.report.findFirstOrThrow({ where: { email: r.email } });
    return { key: queueKey(row.targetType as "STORY" | "PASSAGE" | "PSEUDONYM", row.targetId), email: r.email, row };
  }

  const reportsOf = (key: string) => {
    const [targetType, targetId] = key.split(".") as ["STORY" | "PASSAGE" | "PSEUDONYM", string];
    return db.report.findMany({ where: { targetType, targetId }, orderBy: { createdAt: "asc" } });
  };

  beforeAll(async () => {
    batchId = (await db.batch.create({ data: { name: `moderation-${salt}`, quantity: 0 } })).id;
    a1 = (await mkUser("a1", "Admin1", "ADMIN")).id;
    a2 = (await mkUser("a2", "Admin2", "ADMIN")).id;
  });

  afterAll(async () => {
    await db.report.deleteMany({ where: { passage: { token: { batchId } } } });
    await db.moderationDecision.deleteMany({ where: { adminId: { in: [a1, a2] } } });
    await db.story.deleteMany({ where: { passage: { token: { batchId } } } });
    await db.passage.deleteMany({ where: { token: { batchId } } });
    await db.token.deleteMany({ where: { batchId } });
    await db.batch.delete({ where: { id: batchId } });
    await db.holder.deleteMany({ where: { id: { in: holderIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("Rejeter: shows the story again and tells the reporter in their language", async () => {
    const c = await chain("reject");
    const ra = await report(c.leo.story.id, "CONCERNS_ME", "en");
    expect((await db.story.findUniqueOrThrow({ where: { id: c.leo.story.id } })).hidden).toBe(true);

    const res = await decideReport(ra.key, "REJECT", a1);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect((await db.story.findUniqueOrThrow({ where: { id: c.leo.story.id } })).hidden).toBe(false);
    const [row] = await reportsOf(ra.key);
    expect(row.status).toBe("REJECTED");
    expect(row.decisionId).not.toBeNull();
    expect(row.resolvedAt).not.toBeNull();
    const decision = await db.moderationDecision.findUniqueOrThrow({ where: { id: row.decisionId! } });
    expect(decision).toMatchObject({ action: "REJECT", adminId: a1, tokenCode: c.code, subjectName: "Léo", targetType: "STORY", targetId: c.leo.story.id, comment: null });
    expect(res.mails).toHaveLength(1);
    expect(res.mails[0].to).toBe(ra.email);
    expect(res.mails[0].subject).toBe("Your report has been reviewed");
    // R8: the reporter may be a stranger (token of the month page): the mail never hands out the code.
    for (const part of [res.mails[0].subject, res.mails[0].text, res.mails[0].html]) expect(part).not.toContain(c.code);
  });

  it("Masquer on an auto-hidden story: keeps it hidden, mails only the reporter", async () => {
    const c = await chain("hide-hidden");
    const r = await report(c.leo.story.id, "CONCERNS_ME");
    const res = await decideReport(r.key, "HIDE", a1, "  ");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect((await db.story.findUniqueOrThrow({ where: { id: c.leo.story.id } })).hidden).toBe(true);
    expect((await reportsOf(r.key)).map((x) => x.status)).toEqual(["ACCEPTED"]);
    expect(res.mails).toHaveLength(1);
    expect(res.mails[0]).toMatchObject({ to: r.email, subject: "Ton signalement a été traité" });
    expect(res.mails[0].text).toContain("le contenu est masqué");
    for (const part of [res.mails[0].subject, res.mails[0].text, res.mails[0].html]) expect(part).not.toContain(c.code);
  });

  it("Masquer on a visible story: hides it, mails both reporters and the account author", async () => {
    const c = await chain("hide-visible", { ninaAccount: true });
    const r1 = await report(c.nina.story.id, "INAPPROPRIATE");
    const r2 = await report(c.nina.story.id, "INAPPROPRIATE");
    expect((await db.story.findUniqueOrThrow({ where: { id: c.nina.story.id } })).hidden).toBe(false);

    const res = await decideReport(r1.key, "HIDE", a1, " Note ");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect((await db.story.findUniqueOrThrow({ where: { id: c.nina.story.id } })).hidden).toBe(true);
    const rows = await reportsOf(r1.key);
    expect(rows.map((x) => x.status)).toEqual(["ACCEPTED", "ACCEPTED"]);
    expect(new Set(rows.map((x) => x.decisionId)).size).toBe(1);
    expect((await db.moderationDecision.findUniqueOrThrow({ where: { id: rows[0].decisionId! } })).comment).toBe("Note");
    expect(res.mails).toHaveLength(3);
    expect(res.mails.filter((m) => m.subject === "Ton signalement a été traité").map((m) => m.to).sort()).toEqual([r1.email, r2.email].sort());
    const author = res.mails.find((m) => m.subject === "Ton récit a été masqué");
    expect(author?.to).toBe(c.ninaUser!.email);
    expect(author?.text).toContain(`https://ricochet.test/j/${c.code}`);
  });

  it("notifies the author (story hidden) and the reporter accounts (report resolved), and nobody else", async () => {
    const c = await chain("notif-hide", { ninaAccount: true });
    const rita = await mkUser("notif-rita", "Rita");
    const asRita = await fileReport(
      { storyId: c.nina.story.id, reason: "OTHER", explanation: "Une explication valable" },
      {
        identity: { keyHash: `k-notif-${salt}`, user: { id: rita.id, pseudonym: "Rita", pseudonymMasked: false } },
        userEmail: rita.email,
        deviceId: `dev-notif-${salt}`,
        locale: "fr",
      },
    );
    expect(asRita.ok).toBe(true);
    await report(c.nina.story.id, "OTHER"); // reporter without an account
    const key = queueKey("STORY", c.nina.story.id);
    const reportRow = await db.report.findFirstOrThrow({ where: { reporterUserId: rita.id } });

    expect((await decideReport(key, "HIDE", a1)).ok).toBe(true);
    const author = await db.notification.findMany({ where: { userId: c.ninaUser!.id } });
    expect(author).toHaveLength(1);
    expect(author[0]).toMatchObject({ type: "STORY_HIDDEN", targetType: "passage", targetId: c.nina.passage.id, read: false });
    const reporterRows = await db.notification.findMany({ where: { userId: rita.id } });
    expect(reporterRows).toHaveLength(1);
    expect(reporterRows[0]).toMatchObject({ type: "REPORT_RESOLVED", targetType: "report", targetId: reportRow.id });
    expect(await db.notification.count({ where: { type: "REPORT_RESOLVED", targetId: { in: (await reportsOf(key)).map((r) => r.id) } } })).toBe(1);
  });

  it("REJECT notifies the reporter account only, and an already hidden story is not announced again", async () => {
    const c = await chain("notif-reject", { ninaAccount: true });
    const rita = await mkUser("notif-rita2", "Rita");
    await fileReport(
      { storyId: c.nina.story.id, reason: "CONCERNS_ME", explanation: "Une explication valable" },
      {
        identity: { keyHash: `k-notif2-${salt}`, user: { id: rita.id, pseudonym: "Rita", pseudonymMasked: false } },
        userEmail: rita.email,
        deviceId: `dev-notif2-${salt}`,
        locale: "fr",
      },
    );
    // The automatic hiding already told the author once.
    expect(await db.notification.count({ where: { userId: c.ninaUser!.id, type: "STORY_HIDDEN" } })).toBe(1);
    expect((await decideReport(queueKey("STORY", c.nina.story.id), "REJECT", a1)).ok).toBe(true);
    expect(await db.notification.count({ where: { userId: c.ninaUser!.id } })).toBe(1);
    expect(await db.notification.findMany({ where: { userId: rita.id }, select: { type: true } })).toEqual([{ type: "REPORT_RESOLVED" }]);
  });

  it("gives no row to a reporter whose account the decision erases", async () => {
    const c = await chain("notif-erase", { ninaAccount: true });
    await fileReport(
      { storyId: c.nina.story.id, reason: "OTHER", explanation: "Une explication valable" },
      {
        identity: { keyHash: `k-notif3-${salt}`, user: { id: c.ninaUser!.id, pseudonym: "Nina", pseudonymMasked: false } },
        userEmail: c.ninaUser!.email,
        deviceId: `dev-notif3-${salt}`,
        locale: "fr",
      },
    );
    expect((await decideReport(queueKey("STORY", c.nina.story.id), "DELETE_ACCOUNT", a1)).ok).toBe(true);
    expect(await db.notification.count({ where: { userId: c.ninaUser!.id } })).toBe(0);
  });

  it("Supprimer: deletes the story and its versions, keeps the reports", async () => {
    const c = await chain("delete");
    await db.storyVersion.create({ data: { storyId: c.leo.story.id, text: `old-${salt}`, photoUrls: [] } });
    const r = await report(c.leo.story.id, "OTHER");
    const res = await decideReport(r.key, "DELETE", a1);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(await db.story.count({ where: { id: c.leo.story.id } })).toBe(0);
    expect(await db.storyVersion.count({ where: { text: `old-${salt}` } })).toBe(0);
    const rows = await reportsOf(r.key);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ storyId: null, status: "ACCEPTED" });
    const author = res.mails.find((m) => m.to === c.leoUser.email);
    expect(author?.subject).toBe("Ton récit a été supprimé");
    expect(res.mails).toHaveLength(2);
    // A receiver's story cannot be written again anyway: the passage stays open to its giver.
    expect((await db.passage.findUniqueOrThrow({ where: { id: c.leo.passage.id } })).giverVersionClosed).toBe(false);
  });

  it("Supprimer on a giver's version: the giver cannot publish another one", async () => {
    const c = await chain("delete-giver");
    const r = await report(c.giverNote.id, "OTHER");
    expect((await decideReport(r.key, "DELETE", a1)).ok).toBe(true);
    expect(await db.story.count({ where: { id: c.giverNote.id } })).toBe(0);
    expect((await db.passage.findUniqueOrThrow({ where: { id: c.leo.passage.id } })).giverVersionClosed).toBe(true);
    const view = await getTokenView(c.code);
    expect(view?.passages.find((p) => p.id === c.leo.passage.id)).toMatchObject({ giverStory: null, giverVersionClosed: true });
  });

  it("Marquer contesté: hides the passage's content and tells its receiver", async () => {
    const c = await chain("dispute");
    const r = await report(c.leo.story.id, "ABUSIVE_CLAIM");
    expect(r.key).toBe(queueKey("PASSAGE", c.leo.passage.id));
    const res = await decideReport(r.key, "MARK_DISPUTED", a1);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect((await db.passage.findUniqueOrThrow({ where: { id: c.leo.passage.id } })).disputed).toBe(true);
    const view = (await getTokenView(c.code))!;
    const p = view.passages.find((x) => x.id === c.leo.passage.id)!;
    expect(p.disputed).toBe(true);
    const stories = [p.receiverStory, p.giverStory, p.originStory].filter((s) => s !== null);
    expect(stories).toHaveLength(2);
    expect(stories.every((s) => s.hidden)).toBe(true);
    const receiver = res.mails.find((m) => m.to === c.leoUser.email);
    expect(receiver?.subject).toBe("Ton passage a été marqué comme contesté");
  });

  it("Remplacer le pseudo on an account: masks the user and all its holders", async () => {
    const c = await chain("mask-account");
    const other = await soloToken({ pseudonym: "Léo", userId: c.leoUser.id });
    const r = await report(c.leo.story.id, "PSEUDONYM_INAPPROPRIATE");
    expect(r.key).toBe(queueKey("PSEUDONYM", c.leo.holder.id));
    const res = await decideReport(r.key, "REPLACE_PSEUDONYM", a1);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const user = await db.user.findUniqueOrThrow({ where: { id: c.leoUser.id } });
    expect(user).toMatchObject({ pseudonymMasked: true, pseudonym: "Léo" });
    const holders = await db.holder.findMany({ where: { id: { in: [c.leo.holder.id, other.holder.id] } } });
    expect(holders.every((h) => h.pseudonymMasked && h.pseudonym === "Léo")).toBe(true);
    const author = res.mails.find((m) => m.to === c.leoUser.email);
    expect(author?.subject).toBe("Choisis un nouveau pseudo");
    const [row] = await reportsOf(r.key);
    expect((await db.moderationDecision.findUniqueOrThrow({ where: { id: row.decisionId! } })).subjectName).toBe("Léo");
  });

  it("Remplacer le pseudo on an account: also masks its browsers' unattached holders with that pseudonym, and restores them", async () => {
    const c = await chain("mask-account-browser");
    const leoKey = c.leo.holder.browserToken!;
    const sameName = await soloToken({ pseudonym: "Léo", browserToken: leoKey });
    const otherName = await soloToken({ pseudonym: "Autre", browserToken: leoKey });
    const otherBrowser = await soloToken({ pseudonym: "Léo", browserToken: `elsewhere-${salt}` });
    const r = await report(c.leo.story.id, "PSEUDONYM_INAPPROPRIATE");
    expect((await decideReport(r.key, "REPLACE_PSEUDONYM", a1)).ok).toBe(true);
    const masked = async (id: string) => (await db.holder.findUniqueOrThrow({ where: { id } })).pseudonymMasked;
    expect(await masked(sameName.holder.id)).toBe(true);
    expect(await masked(otherName.holder.id)).toBe(false);
    expect(await masked(otherBrowser.holder.id)).toBe(false);

    expect((await decideDirect({ action: "RESTORE", targetType: "PSEUDONYM", targetId: c.leo.holder.id }, a1)).ok).toBe(true);
    expect(await masked(sameName.holder.id)).toBe(false);
    expect(await masked(c.leo.holder.id)).toBe(false);
  });

  it("Remplacer le pseudo without an account: masks the same browser's holders with that pseudonym only", async () => {
    const c = await chain("mask-browser");
    const t2 = await soloToken({ pseudonym: "Julien", browserToken: c.julienKey });
    const t3 = await soloToken({ pseudonym: "Autre", browserToken: c.julienKey });
    const elsewhere = await soloToken({ pseudonym: "Julien", browserToken: `other-${salt}` });
    const r = await report(c.julien.story.id, "PSEUDONYM_INAPPROPRIATE");
    const res = await decideReport(r.key, "REPLACE_PSEUDONYM", a1);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const masked = async (id: string) => (await db.holder.findUniqueOrThrow({ where: { id } })).pseudonymMasked;
    expect(await masked(c.julien.holder.id)).toBe(true);
    expect(await masked(t2.holder.id)).toBe(true);
    expect(await masked(t3.holder.id)).toBe(false);
    expect(await masked(elsewhere.holder.id)).toBe(false);
    expect((await db.holder.findUniqueOrThrow({ where: { id: c.julien.holder.id } })).pseudonym).toBe("Julien");
    expect(res.mails.map((m) => m.to)).toEqual([r.email]);
  });

  it("a second pseudonym report on the same account is closed by confirming the mask, without a new mail to the author", async () => {
    const c = await chain("mask-twice");
    const other = await soloToken({ pseudonym: "Léo", userId: c.leoUser.id });
    const r1 = await report(c.leo.story.id, "PSEUDONYM_INAPPROPRIATE");
    const r2 = await report(other.story.id, "PSEUDONYM_INAPPROPRIATE");
    expect(r1.key).not.toBe(r2.key);
    expect((await decideReport(r1.key, "REPLACE_PSEUDONYM", a1)).ok).toBe(true);
    const res = await decideReport(r2.key, "REPLACE_PSEUDONYM", a2);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.mails.map((m) => m.to)).toEqual([r2.email]);
    expect(res.mails[0].text).toContain("le pseudo est remplacé");
    expect((await reportsOf(r2.key))[0].status).toBe("ACCEPTED");
  });

  it("a report on an author already erased is closed by confirming the erasure", async () => {
    const c = await chain("erase-twice");
    const other = await soloToken({ pseudonym: "Léo", userId: c.leoUser.id });
    const r1 = await report(c.leo.story.id, "OTHER");
    const r2 = await report(other.story.id, "OTHER");
    expect((await decideReport(r1.key, "DELETE_ACCOUNT", a1)).ok).toBe(true);
    const res = await decideReport(r2.key, "DELETE_ACCOUNT", a2);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.mails.map((m) => m.to)).toEqual([r2.email]);
    expect(res.mails[0].text).toContain("le compte de son auteur est supprimé");
    expect((await reportsOf(r2.key))[0].status).toBe("ACCEPTED");
  });

  it("Supprimer le compte on an account: erases it and logs the pseudonym", async () => {
    const c = await chain("erase-account");
    await db.user.update({ where: { id: c.leoUser.id }, data: { pseudonymMasked: true } });
    await db.holder.update({ where: { id: c.leo.holder.id }, data: { pseudonymMasked: true } });
    const r = await report(c.leo.story.id, "OTHER");
    const res = await decideReport(r.key, "DELETE_ACCOUNT", a1);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(await db.user.count({ where: { id: c.leoUser.id } })).toBe(0);
    expect(await db.story.count({ where: { authorId: c.leo.holder.id } })).toBe(0);
    expect(await db.holder.findUniqueOrThrow({ where: { id: c.leo.holder.id } })).toMatchObject({
      userId: null,
      pseudonym: null,
      browserToken: null,
      pseudonymMasked: false,
    });
    const view = (await getTokenView(c.code))!;
    expect(view.passages.find((x) => x.id === c.leo.passage.id)!.receiverName).toBeNull();
    const [row] = await reportsOf(r.key);
    expect(row.status).toBe("ACCEPTED");
    expect(await db.moderationDecision.findUniqueOrThrow({ where: { id: row.decisionId! } })).toMatchObject({
      action: "DELETE_ACCOUNT",
      subjectName: "Léo",
    });
    expect(res.mails.map((m) => m.to)).toEqual([r.email]);
  });

  it("Supprimer le compte without an account: erases the browser's stories under that pseudonym and anonymises those holders", async () => {
    const c = await chain("erase-browser");
    const t2 = await soloToken({ pseudonym: "Julien", browserToken: c.julienKey });
    const t3 = await soloToken({ pseudonym: "Autre", browserToken: c.julienKey });
    const r = await report(c.julien.story.id, "OTHER");
    await db.holder.updateMany({ where: { id: { in: [c.julien.holder.id, t2.holder.id] } }, data: { pseudonymMasked: true } });
    const res = await decideReport(r.key, "DELETE_ACCOUNT", a1);
    expect(res.ok).toBe(true);
    const ids = [c.julien.holder.id, t2.holder.id];
    expect(await db.story.count({ where: { authorId: { in: ids } } })).toBe(0);
    const holders = await db.holder.findMany({ where: { id: { in: ids } } });
    expect(holders.every((h) => h.pseudonym === null && h.browserToken === null && !h.pseudonymMasked)).toBe(true);
    // Another pseudonym on the same (possibly shared) phone is someone else: untouched.
    expect(await db.story.count({ where: { id: t3.story.id } })).toBe(1);
    expect(await db.holder.findUniqueOrThrow({ where: { id: t3.holder.id } })).toMatchObject({ pseudonym: "Autre", browserToken: c.julienKey });
    const view = (await getTokenView(c.code))!;
    expect(view.passages.find((x) => x.id === c.julien.passage.id)!.receiverName).toBeNull();
    expect(await db.story.count({ where: { id: c.leo.story.id } })).toBe(1);
    expect((await db.holder.findUniqueOrThrow({ where: { id: c.leo.holder.id } })).pseudonym).toBe("Léo");
  });

  it("Supprimer le compte on an admin author: not applicable, nothing changes", async () => {
    const admin = await mkUser("author-admin", "Chef", "ADMIN");
    const t = await soloToken({ pseudonym: "Chef", userId: admin.id });
    const r = await report(t.story.id, "OTHER");
    expect(await decideReport(r.key, "DELETE_ACCOUNT", a1)).toEqual({ ok: false, reason: "notApplicable" });
    expect(await db.user.count({ where: { id: admin.id } })).toBe(1);
    expect(await db.story.count({ where: { id: t.story.id } })).toBe(1);
    expect((await reportsOf(r.key)).map((x) => x.status)).toEqual(["OPEN"]);
  });

  it("refuses an action that is no longer available and writes nothing", async () => {
    const c = await chain("unavailable");
    const r = await report(c.leo.story.id, "OTHER");
    expect(await deleteStory(c.leo.story.id, c.leoUser.id)).toEqual({ ok: true });
    expect(await decideReport(r.key, "HIDE", a1)).toEqual({ ok: false, reason: "notApplicable" });
    const rows = await reportsOf(r.key);
    expect(rows.map((x) => [x.status, x.decisionId])).toEqual([["OPEN", null]]);
  });

  it("two decisions at once: exactly one wins", async () => {
    const c = await chain("race");
    const r = await report(c.nina.story.id, "INAPPROPRIATE");
    await report(c.nina.story.id, "INAPPROPRIATE");
    const results = await Promise.all([decideReport(r.key, "HIDE", a1), decideReport(r.key, "REJECT", a2)]);
    expect(results.filter((x) => x.ok)).toHaveLength(1);
    expect(results.filter((x) => !x.ok)).toEqual([{ ok: false, reason: "alreadyHandled" }]);
    const rows = await reportsOf(r.key);
    expect(new Set(rows.map((x) => x.decisionId)).size).toBe(1);
    expect(await db.moderationDecision.count({ where: { targetType: "STORY", targetId: c.nina.story.id } })).toBe(1);
    expect(await decideReport(r.key, "HIDE", a1)).toEqual({ ok: false, reason: "alreadyHandled" });
  });

  it("a direct hide and a report decision at once tell the author once", async () => {
    const c = await chain("race-hide");
    const r = await report(c.leo.story.id, "OTHER");
    const results = await Promise.all([
      decideDirect({ action: "HIDE", targetType: "STORY", targetId: c.leo.story.id }, a1),
      decideReport(r.key, "HIDE", a2),
    ]);
    // Whichever goes second sees the story hidden: the direct hide is then not applicable,
    // and the report decision only confirms the hiding.
    expect(results[1].ok).toBe(true);
    if (!results[0].ok) expect(results[0]).toEqual({ ok: false, reason: "notApplicable" });
    const mails = results.flatMap((x) => (x.ok ? x.mails : []));
    expect(mails.filter((m) => m.subject === "Ton récit a été masqué")).toHaveLength(1);
    expect((await db.story.findUniqueOrThrow({ where: { id: c.leo.story.id } })).hidden).toBe(true);
  });

  it("mails a reporter with an account at the account's current address and language", async () => {
    const c = await chain("reporter-account");
    const user = await mkUser("rep-account", "Rita");
    const res1 = await fileReport(
      { storyId: c.nina.story.id, reason: "OTHER", explanation: "Une explication valable" },
      {
        identity: { keyHash: `k-rep-${salt}`, user: { id: user.id, pseudonym: "Rita", pseudonymMasked: false } },
        userEmail: user.email,
        deviceId: `dev-rep-${salt}`,
        locale: "fr",
      },
    );
    expect(res1.ok).toBe(true);
    const row = await db.report.findFirstOrThrow({ where: { reporterUserId: user.id } });
    expect(row).toMatchObject({ email: user.email, locale: "fr" });
    const newEmail = `rep-new-${salt}@test.local`;
    await db.user.update({ where: { id: user.id }, data: { email: newEmail, locale: "en" } });
    const res = await decideReport(queueKey("STORY", c.nina.story.id), "REJECT", a1);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.mails).toHaveLength(1);
    expect(res.mails[0]).toMatchObject({ to: newEmail, subject: "Your report has been reviewed" });
    expect(res.mails[0].text).toContain("Hello Rita,");
  });

  it("bad keys are not found", async () => {
    expect(await decideReport("STORY.unknown", "HIDE", a1)).toEqual({ ok: false, reason: "notFound" });
    expect(await decideReport("nope", "HIDE", a1)).toEqual({ ok: false, reason: "notFound" });
  });

  describe("decideDirect", () => {
    it("restores a disputed passage and logs a decision without report", async () => {
      const c = await chain("restore-passage");
      await db.passage.update({ where: { id: c.leo.passage.id }, data: { disputed: true } });
      const res = await decideDirect({ action: "RESTORE", targetType: "PASSAGE", targetId: c.leo.passage.id }, a1);
      expect(res).toEqual({ ok: true, mails: [] });
      expect((await db.passage.findUniqueOrThrow({ where: { id: c.leo.passage.id } })).disputed).toBe(false);
      const decisions = await db.moderationDecision.findMany({
        where: { targetType: "PASSAGE", targetId: c.leo.passage.id },
        include: { _count: { select: { reports: true } } },
      });
      expect(decisions).toHaveLength(1);
      expect(decisions[0]).toMatchObject({ action: "RESTORE", tokenCode: c.code, subjectName: "Léo", _count: { reports: 0 } });
    });

    it("refuses to restore a visible story", async () => {
      const c = await chain("restore-visible");
      expect(await decideDirect({ action: "RESTORE", targetType: "STORY", targetId: c.leo.story.id }, a1)).toEqual({
        ok: false,
        reason: "notApplicable",
      });
    });

    it("hides a story, mails its account author, and leaves open reports open", async () => {
      const c = await chain("direct-hide");
      const r = await report(c.leo.story.id, "OTHER");
      const res = await decideDirect({ action: "HIDE", targetType: "STORY", targetId: c.leo.story.id }, a1);
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      expect((await db.story.findUniqueOrThrow({ where: { id: c.leo.story.id } })).hidden).toBe(true);
      expect(res.mails).toHaveLength(1);
      expect(res.mails[0]).toMatchObject({ to: c.leoUser.email, subject: "Ton récit a été masqué" });
      expect(res.mails[0].text).toContain("a été masqué par la modération");
      expect(res.mails[0].text).not.toContain("signalement");
      expect((await reportsOf(r.key)).map((x) => x.status)).toEqual(["OPEN"]);
      expect(await decideDirect({ action: "HIDE", targetType: "STORY", targetId: c.leo.story.id }, a1)).toEqual({
        ok: false,
        reason: "notApplicable",
      });
      expect(await decideDirect({ action: "RESTORE", targetType: "STORY", targetId: c.leo.story.id }, a1)).toEqual({ ok: true, mails: [] });
      expect((await db.story.findUniqueOrThrow({ where: { id: c.leo.story.id } })).hidden).toBe(false);
    });

    it("a direct hide gives the account author one STORY_HIDDEN row", async () => {
      const c = await chain("direct-notif");
      expect((await decideDirect({ action: "HIDE", targetType: "STORY", targetId: c.leo.story.id }, a1)).ok).toBe(true);
      const rows = await db.notification.findMany({ where: { userId: c.leoUser.id } });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ type: "STORY_HIDDEN", targetType: "passage", targetId: c.leo.passage.id });
    });

    it("restores Léo's pseudonym on the user and all holders", async () => {
      const c = await chain("restore-pseudo");
      const other = await soloToken({ pseudonym: "Léo", userId: c.leoUser.id });
      const r = await report(c.leo.story.id, "PSEUDONYM_INAPPROPRIATE");
      expect((await decideReport(r.key, "REPLACE_PSEUDONYM", a1)).ok).toBe(true);
      const res = await decideDirect({ action: "RESTORE", targetType: "PSEUDONYM", targetId: c.leo.holder.id }, a1);
      expect(res).toEqual({ ok: true, mails: [] });
      expect((await db.user.findUniqueOrThrow({ where: { id: c.leoUser.id } })).pseudonymMasked).toBe(false);
      const holders = await db.holder.findMany({ where: { id: { in: [c.leo.holder.id, other.holder.id] } } });
      expect(holders.map((h) => h.pseudonymMasked)).toEqual([false, false]);
      expect(await decideDirect({ action: "RESTORE", targetType: "PSEUDONYM", targetId: c.leo.holder.id }, a1)).toEqual({
        ok: false,
        reason: "notApplicable",
      });
    });

    it("rejects HIDE on a non-story target and unknown targets", async () => {
      const c = await chain("direct-misc");
      expect(await decideDirect({ action: "HIDE", targetType: "PASSAGE", targetId: c.leo.passage.id }, a1)).toEqual({
        ok: false,
        reason: "notApplicable",
      });
      expect(await decideDirect({ action: "RESTORE", targetType: "STORY", targetId: `missing-${salt}` }, a1)).toEqual({
        ok: false,
        reason: "notFound",
      });
    });
  });

  describe("deleteUserByAdmin", () => {
    it("refuses an admin", async () => {
      const admin = await mkUser("del-admin", "Chef2", "ADMIN");
      expect(await deleteUserByAdmin(admin.id, a1)).toEqual({ ok: false, reason: "admin" });
      expect(await db.user.count({ where: { id: admin.id } })).toBe(1);
    });

    it("erases a user and logs DELETE_ACCOUNT with the pseudonym", async () => {
      const c = await chain("del-user");
      expect(await deleteUserByAdmin(c.leoUser.id, a1, "Abus répétés")).toEqual({ ok: true });
      expect(await db.user.count({ where: { id: c.leoUser.id } })).toBe(0);
      expect(await db.story.count({ where: { authorId: c.leo.holder.id } })).toBe(0);
      const decision = await db.moderationDecision.findFirstOrThrow({ where: { adminId: a1, action: "DELETE_ACCOUNT", comment: "Abus répétés" } });
      expect(decision.subjectName).toBe("Léo");
      expect(await deleteUserByAdmin(c.leoUser.id, a1)).toEqual({ ok: false, reason: "notFound" });
    });
  });
});
