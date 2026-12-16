import "dotenv/config";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";
import { sendMail } from "./mailer";
import { hashPassword, verifyPassword } from "./password";
import { requestPasswordReset, resetPassword, sendVerificationEmail } from "./accounts";
import {
  buildAccountExport,
  changePassword,
  checkCurrentPassword,
  confirmEmailChange,
  requestEmailChange,
  updatePseudonym,
} from "./profile";
import { maskEmail } from "@/lib/mask-email";
import { createSession } from "./sessions";

vi.mock("./mailer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./mailer")>()),
  sendMail: vi.fn(async () => {}),
}));

const run = Boolean(process.env.DATABASE_URL);
const sendMailMock = vi.mocked(sendMail);

describe.skipIf(!run)("profile", () => {
  const salt = Math.random().toString(36).slice(2, 10);
  const email = (n: string) => `prof-${salt}-${n}@test.local`;
  const userIds: string[] = [];
  const holderIds: string[] = [];
  let batchId = "";
  const codes: string[] = [];
  const reportIds: string[] = [];

  async function mkUser(n: string, password = "old password 1") {
    const u = await db.user.create({
      data: { email: email(n), passwordHash: await hashPassword(password), pseudonym: "U" + n, emailVerified: false },
    });
    userIds.push(u.id);
    return u;
  }
  async function mkHolder(userId: string | null, pseudonym = "H") {
    const h = await db.holder.create({ data: { userId, pseudonym, browserToken: userId ? null : `bt-${salt}` } });
    holderIds.push(h.id);
    return h;
  }
  async function mkToken() {
    if (!batchId) batchId = (await db.batch.create({ data: { name: `prof-${salt}`, quantity: 0 } })).id;
    const code = generateTokenCode();
    codes.push(code);
    return db.token.create({ data: { code, batchId } });
  }
  const passageData = (tokenId: string, receiverId: string, giverId: string | null, type: "ORIGIN" | "GOOD_DEED") => ({
    tokenId,
    receiverId,
    giverId,
    type,
    date: new Date("2026-11-14T00:00:00Z"),
    lat: 48.5,
    lng: 7.7,
    locationPrecision: "CITY" as const,
    locationLabel: "Strasbourg",
  });
  const lastLink = () => sendMailMock.mock.calls.at(-1)![0].text.match(/\/confirm-email\?token=([A-Za-z0-9_-]+)/)![1];

  beforeEach(() => {
    sendMailMock.mockClear();
    sendMailMock.mockResolvedValue(undefined);
  });

  afterAll(async () => {
    await db.report.deleteMany({ where: { id: { in: reportIds } } });
    await db.story.deleteMany({ where: { author: { id: { in: holderIds } } } });
    await db.tokenSubscription.deleteMany({ where: { userId: { in: userIds } } });
    await db.passage.deleteMany({ where: { token: { batchId: batchId || "none" } } });
    await db.token.deleteMany({ where: { batchId: batchId || "none" } });
    if (batchId) await db.batch.delete({ where: { id: batchId } });
    await db.holder.deleteMany({ where: { id: { in: holderIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.authEvent.deleteMany({ where: { key: { contains: `prof-${salt}-` } } });
    await db.authEvent.deleteMany({ where: { key: { in: userIds.map((id) => `emailchange:${id}`) } } });
  });

  it("updatePseudonym changes the user and all their holders only", async () => {
    const u = await mkUser("ps");
    const o = await mkUser("pso");
    const h1 = await mkHolder(u.id);
    const h2 = await mkHolder(u.id);
    const ho = await mkHolder(o.id, "Other");
    await updatePseudonym(u.id, "Camille");
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).pseudonym).toBe("Camille");
    expect((await db.holder.findUniqueOrThrow({ where: { id: h1.id } })).pseudonym).toBe("Camille");
    expect((await db.holder.findUniqueOrThrow({ where: { id: h2.id } })).pseudonym).toBe("Camille");
    expect((await db.holder.findUniqueOrThrow({ where: { id: ho.id } })).pseudonym).toBe("Other");
  });

  it("updatePseudonym clears the moderation mask on the user and their holders", async () => {
    const u = await mkUser("psm");
    await db.user.update({ where: { id: u.id }, data: { pseudonymMasked: true } });
    const h1 = await mkHolder(u.id);
    const h2 = await mkHolder(u.id);
    await db.holder.updateMany({ where: { userId: u.id }, data: { pseudonymMasked: true } });
    await updatePseudonym(u.id, "Nouveau");
    expect(await db.user.findUniqueOrThrow({ where: { id: u.id } })).toMatchObject({ pseudonym: "Nouveau", pseudonymMasked: false });
    for (const h of [h1, h2]) {
      expect(await db.holder.findUniqueOrThrow({ where: { id: h.id } })).toMatchObject({ pseudonym: "Nouveau", pseudonymMasked: false });
    }
  });

  it("updatePseudonym refuses the masked pseudonym again, whatever its case or spaces", async () => {
    const u = await mkUser("psr");
    await db.user.update({ where: { id: u.id }, data: { pseudonym: "Vilain", pseudonymMasked: true } });
    const h = await mkHolder(u.id, "Vilain");
    await db.holder.update({ where: { id: h.id }, data: { pseudonymMasked: true } });
    for (const same of ["Vilain", " vilain ", "VILAIN"]) {
      expect(await updatePseudonym(u.id, same)).toEqual({ ok: false, reason: "samePseudonym" });
    }
    expect(await db.user.findUniqueOrThrow({ where: { id: u.id } })).toMatchObject({ pseudonym: "Vilain", pseudonymMasked: true });
    expect((await db.holder.findUniqueOrThrow({ where: { id: h.id } })).pseudonymMasked).toBe(true);
    expect(await updatePseudonym(u.id, "Gentil")).toEqual({ ok: true });
    expect(await db.user.findUniqueOrThrow({ where: { id: u.id } })).toMatchObject({ pseudonym: "Gentil", pseudonymMasked: false });
  });

  it("updatePseudonym accepts the same pseudonym when it is not masked", async () => {
    const u = await mkUser("pss");
    expect(await updatePseudonym(u.id, ` ${u.pseudonym} `.toLowerCase())).toEqual({ ok: true });
  });

  it("greets a masked account without its pseudonym in account mails", async () => {
    const u = await mkUser("gm");
    await db.user.update({ where: { id: u.id }, data: { pseudonym: `Bad${salt}`, pseudonymMasked: true } });
    await requestPasswordReset(u.email);
    await sendVerificationEmail(u.id);
    await requestEmailChange(u.id, email("gm-new"), "old password 1");
    await vi.waitFor(() => expect(sendMailMock).toHaveBeenCalledTimes(3));
    for (const [m] of sendMailMock.mock.calls) {
      expect(m.text).toMatch(/^Bonjour,/);
      expect(m.text + m.html).not.toContain(`Bad${salt}`);
    }
  });

  describe("email change", () => {
    it("rejects a wrong password and records a login failure", async () => {
      const u = await mkUser("ew");
      expect(await requestEmailChange(u.id, email("ew-new"), "nope nope nope")).toEqual({ ok: false, reason: "wrongPassword" });
      expect(await db.authEvent.count({ where: { key: `login:e:${u.email}` } })).toBe(1);
    });

    it("rejects the current address", async () => {
      const u = await mkUser("es");
      expect(await requestEmailChange(u.id, ` ${u.email.toUpperCase()} `, "old password 1")).toEqual({ ok: false, reason: "sameEmail" });
    });

    it("mails the normalised new address, then confirms once", async () => {
      const u = await mkUser("ec");
      const target = ` ${email("ec-NEW").replace("prof", "Prof")} `;
      expect(await requestEmailChange(u.id, target, "old password 1")).toEqual({ ok: true });
      await vi.waitFor(() => expect(sendMailMock).toHaveBeenCalledTimes(1));
      expect(sendMailMock.mock.calls[0][0].to).toBe(email("ec-new"));
      expect(sendMailMock.mock.calls[0][0].text).toContain("/confirm-email?token=");
      const raw = lastLink();
      expect(await confirmEmailChange(raw)).toMatchObject({ ok: true });
      const after = await db.user.findUniqueOrThrow({ where: { id: u.id } });
      expect(after.email).toBe(email("ec-new"));
      expect(after.emailVerified).toBe(true);
      expect(await confirmEmailChange(raw)).toEqual({ ok: false, reason: "invalid" });
    });

    it("returns one notice for the old address, with the new one masked and no link", async () => {
      const u = await mkUser("nt");
      await requestEmailChange(u.id, email("nt-new"), "old password 1");
      await vi.waitFor(() => expect(sendMailMock).toHaveBeenCalledTimes(1));
      const result = await confirmEmailChange(lastLink());
      if (!result.ok) throw new Error("expected ok");
      expect(result.mails).toHaveLength(1);
      const [mail] = result.mails;
      expect(mail.to).toBe(u.email);
      expect(mail.subject).toBe("L'adresse email de ton compte a changé");
      expect(mail.text).toContain(maskEmail(email("nt-new")));
      expect(mail.text).not.toContain(email("nt-new"));
      expect(mail.text).not.toContain("http");
    });

    it("greets without the pseudonym when it is masked", async () => {
      const u = await mkUser("nm");
      await db.user.update({ where: { id: u.id }, data: { pseudonymMasked: true } });
      await requestEmailChange(u.id, email("nm-new"), "old password 1");
      await vi.waitFor(() => expect(sendMailMock).toHaveBeenCalledTimes(1));
      const result = await confirmEmailChange(lastLink());
      if (!result.ok) throw new Error("expected ok");
      expect(result.mails[0].text).not.toContain(u.pseudonym);
    });

    it("reports emailTaken when another account took the address meanwhile", async () => {
      const u = await mkUser("et");
      await requestEmailChange(u.id, email("et-new"), "old password 1");
      await vi.waitFor(() => expect(sendMailMock).toHaveBeenCalledTimes(1));
      const raw = lastLink();
      await db.user.create({ data: { email: email("et-new"), passwordHash: "x", pseudonym: "X" } }).then((x) => userIds.push(x.id));
      expect(await confirmEmailChange(raw)).toEqual({ ok: false, reason: "emailTaken" });
      expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).email).toBe(u.email);
    });

    it("returns ok and sends nothing for an address that already has an account", async () => {
      const u = await mkUser("ex");
      const other = await mkUser("exo");
      expect(await requestEmailChange(u.id, other.email, "old password 1")).toEqual({ ok: true });
      await new Promise((r) => setTimeout(r, 150));
      expect(sendMailMock).not.toHaveBeenCalled();
    });

    it("does not spend the mail quota of an address that already has an account", async () => {
      const attacker = await mkUser("lk");
      const victim = await mkUser("lkv");
      for (let i = 0; i < 3; i++) {
        expect(await requestEmailChange(attacker.id, victim.email, "old password 1")).toEqual({ ok: true });
      }
      expect(await db.authEvent.count({ where: { key: `mail:${victim.email}` } })).toBe(0);
      await requestPasswordReset(victim.email);
      expect(sendMailMock).toHaveBeenCalledTimes(1);
      expect(sendMailMock.mock.calls[0][0].to).toBe(victim.email);
    });

    it("throttles the requester after 3 requests in an hour, whatever the targets", async () => {
      const u = await mkUser("lt");
      const other = await mkUser("lto");
      for (let i = 0; i < 3; i++) await requestEmailChange(u.id, other.email, "old password 1");
      expect(await requestEmailChange(u.id, email("lt-free"), "old password 1")).toEqual({ ok: true });
      await new Promise((r) => setTimeout(r, 150));
      expect(sendMailMock).not.toHaveBeenCalled();
      expect(await db.authEvent.count({ where: { key: `mail:${email("lt-free")}` } })).toBe(0);
    });

    it("burns the unused reset and verification links when the address changes", async () => {
      const u = await mkUser("lb");
      await requestPasswordReset(u.email);
      await sendVerificationEmail(u.id);
      expect(await db.emailToken.count({ where: { userId: u.id, type: { in: ["RESET_PASSWORD", "VERIFY_EMAIL"] } } })).toBe(2);
      sendMailMock.mockClear();
      await requestEmailChange(u.id, email("lb-new"), "old password 1");
      await vi.waitFor(() => expect(sendMailMock).toHaveBeenCalledTimes(1));
      expect(await confirmEmailChange(lastLink())).toMatchObject({ ok: true });
      expect(
        await db.emailToken.count({ where: { userId: u.id, type: { in: ["RESET_PASSWORD", "VERIFY_EMAIL"] }, usedAt: null } }),
      ).toBe(0);
    });
  });

  describe("a password change cancels a pending address change", () => {
    it("after changePassword, the confirmation link no longer works", async () => {
      const u = await mkUser("pc");
      await requestEmailChange(u.id, email("pc-new"), "old password 1");
      await vi.waitFor(() => expect(sendMailMock).toHaveBeenCalledTimes(1));
      const raw = lastLink();
      await createSession(u.id);
      const sess = await db.session.findFirstOrThrow({ where: { userId: u.id } });
      expect(await changePassword(u.id, sess.id, "old password 1", "brand new pass 1")).toEqual({ ok: true });
      expect(await confirmEmailChange(raw)).toEqual({ ok: false, reason: "invalid" });
      expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).email).toBe(u.email);
    });

    it("after a reset by email, the confirmation link no longer works", async () => {
      const u = await mkUser("pr");
      await requestEmailChange(u.id, email("pr-new"), "old password 1");
      await vi.waitFor(() => expect(sendMailMock).toHaveBeenCalledTimes(1));
      const raw = lastLink();
      sendMailMock.mockClear();
      await requestPasswordReset(u.email);
      await vi.waitFor(() => expect(sendMailMock).toHaveBeenCalledTimes(1));
      const resetLink = sendMailMock.mock.calls.at(-1)![0].text.match(/\/reset-password\?token=([A-Za-z0-9_-]+)/)![1];
      expect(await resetPassword(resetLink, "brand new pass 1")).toMatchObject({ ok: true });
      expect(await confirmEmailChange(raw)).toEqual({ ok: false, reason: "invalid" });
      expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).email).toBe(u.email);
    });
  });

  describe("checkCurrentPassword", () => {
    it("says throttled, not wrong, once the account's login limit is reached", async () => {
      const u = await mkUser("th");
      const now = new Date();
      expect(await checkCurrentPassword(u, "old password 1", now)).toBe("ok");
      expect(await checkCurrentPassword(u, "nope nope nope", now)).toBe("wrongPassword");
      await db.authEvent.createMany({ data: Array.from({ length: 30 }, () => ({ key: `login:e:${u.email}`, createdAt: now })) });
      expect(await checkCurrentPassword(u, "old password 1", now)).toBe("throttled");
      expect(await requestEmailChange(u.id, email("th-new"), "old password 1", now)).toEqual({ ok: false, reason: "throttled" });
      const sess = await createSession(u.id).then(() => db.session.findFirstOrThrow({ where: { userId: u.id } }));
      expect(await changePassword(u.id, sess.id, "old password 1", "brand new pass 1", now)).toEqual({
        ok: false,
        reason: "throttled",
      });
    });
  });

  describe("changePassword", () => {
    it("rejects a wrong current password", async () => {
      const u = await mkUser("pw");
      const s = await createSession(u.id);
      expect(s).toBeTruthy();
      const sess = await db.session.findFirstOrThrow({ where: { userId: u.id } });
      expect(await changePassword(u.id, sess.id, "wrong wrong", "brand new pass 1")).toEqual({ ok: false, reason: "wrongPassword" });
    });

    it("keeps only the current session and stores the new password", async () => {
      const u = await mkUser("pk");
      await createSession(u.id);
      await createSession(u.id);
      const sessions = await db.session.findMany({ where: { userId: u.id } });
      expect(sessions).toHaveLength(2);
      expect(await changePassword(u.id, sessions[0].id, "old password 1", "brand new pass 1")).toEqual({ ok: true });
      const left = await db.session.findMany({ where: { userId: u.id } });
      expect(left.map((s) => s.id)).toEqual([sessions[0].id]);
      const after = await db.user.findUniqueOrThrow({ where: { id: u.id } });
      expect(await verifyPassword("brand new pass 1", after.passwordHash)).toBe(true);
    });
  });

  it("buildAccountExport gives the owner their stored pseudonyms, flags the mask, and lists notifications, devices and reports", async () => {
    const u = await mkUser("exm");
    await db.user.update({ where: { id: u.id }, data: { pseudonym: `Bad${salt}`, pseudonymMasked: true } });
    const mine = await mkHolder(u.id, `Bad${salt}`);
    await db.holder.update({ where: { id: mine.id }, data: { pseudonymMasked: true } });
    const stranger = await mkHolder(null, `StrangerBad${salt}`);
    await db.holder.update({ where: { id: stranger.id }, data: { pseudonymMasked: true } });
    const t = await mkToken();
    const passage = await db.passage.create({ data: passageData(t.id, mine.id, stranger.id, "GOOD_DEED") });
    await db.notification.create({ data: { userId: u.id, type: "NEW_PASSAGE", targetType: "PASSAGE", targetId: passage.id } });
    const device = await db.pushSubscription.create({
      data: { userId: u.id, endpoint: `https://fcm.googleapis.com/fcm/send/${salt}`, p256dh: `p256-${salt}`, auth: `auth-${salt}` },
    });
    const report = await db.report.create({
      data: {
        targetType: "STORY", targetId: passage.id, passageId: passage.id, subjectHolderId: stranger.id,
        reporterKey: `u:${u.id}`, reporterUserId: u.id, deviceId: `dev-${salt}`, locale: "fr", email: u.email,
        relation: "SCAN", reason: "OTHER", explanation: `Filed text ${salt}`,
      },
    });
    reportIds.push(report.id);
    const data = await buildAccountExport(u.id);
    expect(data.profile).toMatchObject({ pseudonym: `Bad${salt}`, pseudonymMasked: true });
    expect(data.passages[0]).toMatchObject({ pseudonym: `Bad${salt}`, pseudonymMasked: true });
    expect(data.notifications).toHaveLength(1);
    expect(data.notifications[0]).toMatchObject({ type: "NEW_PASSAGE", read: false });
    expect(data.pushDevices).toEqual([{ service: "fcm.googleapis.com", createdAt: device.createdAt.toISOString() }]);
    expect(data.reports).toHaveLength(1);
    expect(data.reports[0]).toMatchObject({ explanation: `Filed text ${salt}`, reason: "OTHER", status: "OPEN", email: u.email });
    const json = JSON.stringify(data);
    // Someone else's masked pseudonym stays out; the device keys and the full endpoint never leave the server.
    expect(json).not.toContain(`StrangerBad${salt}`);
    expect(json).not.toContain("/fcm/send/");
    expect(json).not.toContain(`p256-${salt}`);
    expect(json).not.toContain(`auth-${salt}`);
  });

  it("buildAccountExport lists profile, passages and stories without secrets", async () => {
    const u = await mkUser("ex1");
    const mine = await mkHolder(u.id, "Me");
    const stranger = await mkHolder(null, "Stranger");
    const t1 = await mkToken();
    const t2 = await mkToken();
    // t1: I received it (origin by a stranger); t2: I gave it to a stranger.
    const p1 = await db.passage.create({ data: passageData(t1.id, mine.id, stranger.id, "GOOD_DEED") });
    const p2 = await db.passage.create({
      data: { ...passageData(t2.id, stranger.id, mine.id, "GOOD_DEED"), tokenOfTheMonthConsent: true },
    });
    const story = await db.story.create({
      data: { passageId: p1.id, authorId: mine.id, authorRole: "RECEIVER", text: "Merci", language: "fr" },
    });
    await db.storyVersion.create({ data: { storyId: story.id, text: "Avant", photoUrls: [] } });
    void p2;
    await db.tokenSubscription.create({
      data: { userId: u.id, tokenId: t1.id, push: true, email: false, unsubscribeKey: `exp-${salt}` },
    });

    const data = await buildAccountExport(u.id, new Date("2026-12-14T10:00:00Z"));
    expect(data.exportedAt).toBe("2026-12-14T10:00:00.000Z");
    expect(data.profile.email).toBe(u.email);
    const received = data.passages.find((p) => p.token === t1.code)!;
    const given = data.passages.find((p) => p.token === t2.code)!;
    expect(received).toMatchObject({ role: "receiver", pseudonym: "Me", tokenOfTheMonthConsent: false });
    // As the giver: published under my holder's pseudonym; the consent is the receiver's choice, not mine.
    expect(given).toMatchObject({ role: "giver", pseudonym: "Me" });
    expect(given).not.toHaveProperty("tokenOfTheMonthConsent");
    expect(data.alerts).toEqual([{ code: t1.code, push: true, email: false }]);
    expect(data.stories).toHaveLength(1);
    expect(data.stories[0].token).toBe(t1.code);
    expect(data.stories[0].versions).toHaveLength(1);
    const json = JSON.stringify(data);
    for (const bad of ["scrypt$", "tokenHash", "browserToken", "passwordHash", "unsubscribeKey", `exp-${salt}`]) expect(json).not.toContain(bad);
  });
});
