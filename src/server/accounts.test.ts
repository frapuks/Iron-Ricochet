import "dotenv/config";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";
import {
  attachBrowserHolders,
  attachHolder,
  findBrowserCurrentHolder,
  listAttachableHolders,
  logIn,
  requestPasswordReset,
  resetPassword,
  signUp,
  verifyEmail,
} from "./accounts";
import { sendMail } from "./mailer";
import { hashPassword } from "./password";
import { createSession } from "./sessions";

vi.mock("./mailer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./mailer")>()),
  sendMail: vi.fn(async () => {}),
}));

const run = Boolean(process.env.DATABASE_URL);
const sendMailMock = vi.mocked(sendMail);

describe.skipIf(!run)("accounts", () => {
  const salt = Math.random().toString(36).slice(2, 10);
  const email = (n: string) => `acc-${salt}-${n}@test.local`;
  const device = (n: string) => `acc-${salt}-dev-${n}`;
  const userIds: string[] = [];
  const holderIds: string[] = [];
  const tokenIds: string[] = [];
  let batchId = "";

  const signupInput = (e: string, over = {}) => ({
    pseudonym: "Alice",
    email: e,
    password: "correct horse battery",
    ageConfirmed: true as const,
    termsAccepted: true as const,
    ...over,
  });

  async function mkUser(n: string, password = "old password 1") {
    const u = await db.user.create({
      data: { email: email(n), passwordHash: await hashPassword(password), pseudonym: "U" + n },
    });
    userIds.push(u.id);
    return u;
  }
  const lastLink = (path: string) => {
    const text = sendMailMock.mock.calls.at(-1)![0].text;
    return text.match(new RegExp(`${path}\\?token=([A-Za-z0-9_-]+)`))![1];
  };

  beforeEach(() => {
    sendMailMock.mockClear();
    sendMailMock.mockResolvedValue(undefined);
  });

  afterAll(async () => {
    await db.passage.deleteMany({ where: { tokenId: { in: tokenIds } } });
    await db.holder.deleteMany({ where: { id: { in: holderIds } } });
    await db.token.deleteMany({ where: { id: { in: tokenIds } } });
    if (batchId) await db.batch.delete({ where: { id: batchId } });
    await db.user.deleteMany({ where: { email: { contains: `acc-${salt}-` } } });
    await db.authEvent.deleteMany({ where: { key: { contains: `acc-${salt}-` } } });
  });

  describe("signUp", () => {
    it("creates a normalised, unverified user and sends the verification mail", async () => {
      const r = await signUp(signupInput(` ${email("s1").toUpperCase()} `.replace("TEST.LOCAL", "test.local")), {
        deviceId: device("s1"),
        locale: "en",
      });
      expect(r.ok).toBe(true);
      const u = await db.user.findUniqueOrThrow({ where: { email: email("s1") } });
      expect(u.passwordHash.startsWith("scrypt$")).toBe(true);
      expect(u.emailVerified).toBe(false);
      expect(u.locale).toBe("en");
      await vi.waitFor(() => expect(sendMailMock).toHaveBeenCalledTimes(1));
      expect(sendMailMock.mock.calls[0][0].to).toBe(email("s1"));
    });

    it("reports a taken email regardless of case", async () => {
      await signUp(signupInput(email("s2")), { deviceId: device("s2"), locale: "fr" });
      const r = await signUp(signupInput(email("s2").toUpperCase()), { deviceId: device("s2"), locale: "fr" });
      expect(r).toEqual({ ok: false, reason: "emailTaken" });
    });

    it("maps a concurrent duplicate to emailTaken", async () => {
      const ctx = { deviceId: device("s3"), locale: "fr" as const };
      const rs = await Promise.all([signUp(signupInput(email("s3")), ctx), signUp(signupInput(email("s3")), ctx)]);
      expect(rs.filter((r) => r.ok)).toHaveLength(1);
      expect(rs.filter((r) => !r.ok && r.reason === "emailTaken")).toHaveLength(1);
    });

    it("throttles a device after 10 taken attempts", async () => {
      const ctx = { deviceId: device("s4"), locale: "fr" as const };
      await signUp(signupInput(email("s4")), ctx);
      for (let i = 0; i < 10; i++) {
        expect(await signUp(signupInput(email("s4")), ctx)).toEqual({ ok: false, reason: "emailTaken" });
      }
      expect(await signUp(signupInput(email("s4")), ctx)).toEqual({ ok: false, reason: "throttled" });
    }, 60_000);

    it("still succeeds when the mail fails", async () => {
      sendMailMock.mockRejectedValueOnce(new Error("smtp down"));
      const spy = vi.spyOn(console, "error").mockImplementation(() => {});
      const r = await signUp(signupInput(email("s5")), { deviceId: device("s5"), locale: "fr" });
      expect(r.ok).toBe(true);
      await vi.waitFor(() => expect(spy).toHaveBeenCalled());
      spy.mockRestore();
    });

    it("does not wait for the verification mail", async () => {
      let release!: () => void;
      sendMailMock.mockImplementationOnce(() => new Promise<void>((resolve) => (release = resolve)));
      const r = await signUp(signupInput(email("s6")), { deviceId: device("s6"), locale: "fr" });
      expect(r.ok).toBe(true);
      await vi.waitFor(() => expect(sendMailMock).toHaveBeenCalledTimes(1));
      release();
    });
  });

  describe("logIn", () => {
    const password = "correct horse battery";
    it("accepts the right password, case-insensitively on the email", async () => {
      await mkUser("l1", password);
      const r = await logIn({ email: email("l1"), password }, { deviceId: device("l1") });
      expect(r).toMatchObject({ ok: true, locale: "fr" });
      const r2 = await logIn({ email: email("l1").toUpperCase(), password }, { deviceId: device("l1") });
      expect(r2.ok).toBe(true);
    });

    it("rejects a wrong password and an unknown email", async () => {
      await mkUser("l2", password);
      expect(await logIn({ email: email("l2"), password: "nope nope nope" }, { deviceId: device("l2") })).toEqual({
        ok: false,
        reason: "invalid",
      });
      expect(await logIn({ email: email("ghost"), password }, { deviceId: device("l2") })).toEqual({
        ok: false,
        reason: "invalid",
      });
    });

    it("throttles per device and email, not other devices", async () => {
      await mkUser("l3", password);
      for (let i = 0; i < 10; i++) await logIn({ email: email("l3"), password: "bad bad bad" }, { deviceId: device("A") });
      expect(await logIn({ email: email("l3"), password }, { deviceId: device("A") })).toEqual({
        ok: false,
        reason: "throttled",
      });
      expect((await logIn({ email: email("l3"), password }, { deviceId: device("B") })).ok).toBe(true);
    }, 60_000);

    it("throttles an email attacked from many devices", async () => {
      await mkUser("l4", password);
      for (let i = 0; i < 30; i++) {
        await logIn({ email: email("l4"), password: "bad bad bad" }, { deviceId: device(`m${i}`) });
      }
      expect(await logIn({ email: email("l4"), password }, { deviceId: device("C") })).toEqual({
        ok: false,
        reason: "throttled",
      });
    }, 120_000);
  });

  describe("password reset and verification", () => {
    it("ignores unknown emails", async () => {
      await expect(requestPasswordReset(email("nobody"))).resolves.toBeUndefined();
      expect(sendMailMock).not.toHaveBeenCalled();
    });

    it("sends at most 3 mails per hour", async () => {
      await mkUser("r1");
      for (let i = 0; i < 3; i++) await requestPasswordReset(email("r1"));
      expect(sendMailMock).toHaveBeenCalledTimes(3);
      expect(sendMailMock.mock.calls[0][0].text).toContain("/reset-password?token=");
      await requestPasswordReset(email("r1"));
      expect(sendMailMock).toHaveBeenCalledTimes(3);
    });

    it("resets the password, signs everyone out and burns the token", async () => {
      const u = await mkUser("r2", "old password 1");
      await createSession(u.id);
      await requestPasswordReset(email("r2"));
      const token = lastLink("/reset-password");
      expect(await resetPassword(token, "new password 2")).toEqual({ ok: true, userId: u.id, locale: "fr" });
      expect(await logIn({ email: email("r2"), password: "old password 1" }, { deviceId: device("r2") })).toEqual({
        ok: false,
        reason: "invalid",
      });
      expect((await logIn({ email: email("r2"), password: "new password 2" }, { deviceId: device("r2") })).ok).toBe(true);
      expect(await db.session.count({ where: { userId: u.id } })).toBe(0);
      expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).emailVerified).toBe(true);
      expect(await resetPassword(token, "other password 3")).toEqual({ ok: false });
    });

    it("clears the account's failed logins after a reset", async () => {
      const u = await mkUser("r3", "old password 1");
      for (let i = 0; i < 3; i++) {
        await logIn({ email: email("r3"), password: "bad bad bad" }, { deviceId: device(`r3-${i}`) });
      }
      expect(await db.authEvent.count({ where: { key: `login:e:${u.email}` } })).toBe(3);
      await requestPasswordReset(email("r3"));
      expect(await resetPassword(lastLink("/reset-password"), "new password 2")).toMatchObject({ ok: true, locale: "fr" });
      expect(await db.authEvent.count({ where: { key: `login:e:${u.email}` } })).toBe(0);
    });

    it("verifies the email once", async () => {
      await signUp(signupInput(email("v1")), { deviceId: device("v1"), locale: "fr" });
      await vi.waitFor(() => expect(sendMailMock).toHaveBeenCalledTimes(1));
      const token = lastLink("/verify-email");
      expect(await verifyEmail(token)).toBe(true);
      expect(await verifyEmail(token)).toBe(false);
      expect((await db.user.findUniqueOrThrow({ where: { email: email("v1") } })).emailVerified).toBe(true);
    });
  });

  describe("attaching browser holders", () => {
    it("lists and attaches only unattached holders of the key", async () => {
      batchId = (await db.batch.create({ data: { name: `acc-${salt}`, quantity: 3 } })).id;
      const X = "x".repeat(64) + salt;
      const Y = "y".repeat(64) + salt;
      const other = await mkUser("at-other");
      const me = await mkUser("at-me");
      async function mkHolder(name: string, browserToken: string, date: string, userId?: string) {
        const h = await db.holder.create({ data: { pseudonym: name, browserToken, userId } });
        holderIds.push(h.id);
        const t = await db.token.create({ data: { code: generateTokenCode(), batchId } });
        tokenIds.push(t.id);
        await db.passage.create({
          data: {
            tokenId: t.id,
            receiverId: h.id,
            type: "ORIGIN",
            date: new Date(date),
            lat: 48.85,
            lng: 2.35,
            locationPrecision: "EXACT",
            locationLabel: "Paris",
          },
        });
        return { h, code: t.code };
      }
      const h1 = await mkHolder("H1", X, "2026-05-01");
      const h2 = await mkHolder("H2", X, "2026-06-01");
      const h3 = await mkHolder("H3", X, "2026-06-02", other.id);
      const h4 = await mkHolder("H4", Y, "2026-06-03");

      expect(await listAttachableHolders(X)).toEqual([
        { holderId: h2.h.id, pseudonym: "H2", code: h2.code, date: "2026-06-01" },
        { holderId: h1.h.id, pseudonym: "H1", code: h1.code, date: "2026-05-01" },
      ]);
      expect(await attachBrowserHolders(me.id, X)).toBe(2);
      expect(await attachBrowserHolders(me.id, X)).toBe(0);
      expect((await db.holder.findUniqueOrThrow({ where: { id: h3.h.id } })).userId).toBe(other.id);
      expect((await db.holder.findUniqueOrThrow({ where: { id: h4.h.id } })).userId).toBeNull();
    });
  });

  describe("attach filter", () => {
    it("leaves a holder without received passage unattached and matches the listed set", async () => {
      batchId ||= (await db.batch.create({ data: { name: `acc-${salt}`, quantity: 3 } })).id;
      const X = "p".repeat(64) + salt;
      const me = await mkUser("flt-me");
      const empty = await db.holder.create({ data: { pseudonym: "Empty", browserToken: X } });
      const full = await db.holder.create({ data: { pseudonym: "Full", browserToken: X } });
      holderIds.push(empty.id, full.id);
      const t = await db.token.create({ data: { code: generateTokenCode(), batchId } });
      tokenIds.push(t.id);
      await db.passage.create({
        data: {
          tokenId: t.id,
          receiverId: full.id,
          type: "ORIGIN",
          date: new Date("2026-06-01"),
          lat: 48.85,
          lng: 2.35,
          locationPrecision: "EXACT",
          locationLabel: "Paris",
        },
      });
      const listed = (await listAttachableHolders(X)).length;
      expect(await attachBrowserHolders(me.id, X)).toBe(listed);
      expect(listed).toBe(1);
      expect((await db.holder.findUniqueOrThrow({ where: { id: empty.id } })).userId).toBeNull();
      expect((await db.holder.findUniqueOrThrow({ where: { id: full.id } })).userId).toBe(me.id);
    });
  });

  describe("masked holders", () => {
    it("lists a masked holder without its original pseudonym and keeps the mask when attaching", async () => {
      batchId ||= (await db.batch.create({ data: { name: `acc-${salt}`, quantity: 3 } })).id;
      const M = "m".repeat(64) + salt;
      const me = await mkUser("mk-me");
      const h = await db.holder.create({ data: { pseudonym: "LeRoiDesArnaques", browserToken: M, pseudonymMasked: true } });
      holderIds.push(h.id);
      const t = await db.token.create({ data: { code: generateTokenCode(), batchId } });
      tokenIds.push(t.id);
      await db.passage.create({
        data: { tokenId: t.id, receiverId: h.id, type: "ORIGIN", date: new Date("2026-06-01"), lat: 1, lng: 1, locationPrecision: "EXACT", locationLabel: "Paris" },
      });
      const list = await listAttachableHolders(M);
      expect(list).toEqual([{ holderId: h.id, pseudonym: { masked: true }, code: t.code, date: "2026-06-01" }]);
      expect(JSON.stringify(list)).not.toContain("LeRoiDesArnaques");
      expect(await findBrowserCurrentHolder(t.id, M)).toEqual({ id: h.id, pseudonym: "LeRoiDesArnaques", pseudonymMasked: true });
      expect(await attachBrowserHolders(me.id, M)).toBe(1);
      expect((await db.holder.findUniqueOrThrow({ where: { id: h.id } })).pseudonymMasked).toBe(true);
    });

    it("attachHolder keeps the mask", async () => {
      const M = "n".repeat(64) + salt;
      const me = await mkUser("mk-me2");
      const h = await db.holder.create({ data: { pseudonym: "Bad", browserToken: M, pseudonymMasked: true } });
      holderIds.push(h.id);
      expect(await attachHolder(me.id, h.id, M)).toBe(true);
      expect((await db.holder.findUniqueOrThrow({ where: { id: h.id } })).pseudonymMasked).toBe(true);
    });

    it("a masked account masks the holders it attaches, an unmasked one does not", async () => {
      batchId ||= (await db.batch.create({ data: { name: `acc-${salt}`, quantity: 3 } })).id;
      const masked = await mkUser("mk-acc");
      await db.user.update({ where: { id: masked.id }, data: { pseudonymMasked: true } });
      const plain = await mkUser("mk-plain");
      const A = "a".repeat(64) + salt;
      const B = "b".repeat(64) + salt;
      const mk = async (pseudonym: string, key: string) => {
        const h = await db.holder.create({ data: { pseudonym, browserToken: key } });
        holderIds.push(h.id);
        const t = await db.token.create({ data: { code: generateTokenCode(), batchId } });
        tokenIds.push(t.id);
        await db.passage.create({
          data: { tokenId: t.id, receiverId: h.id, type: "ORIGIN", date: new Date("2026-06-01"), lat: 1, lng: 1, locationPrecision: "EXACT", locationLabel: "Paris" },
        });
        return h;
      };
      const viaBrowser = await mk("Nice", A);
      const viaThanks = await mk("Nice2", A);
      const plainOne = await mk("Plain", B);
      expect(await attachHolder(masked.id, viaThanks.id, A)).toBe(true);
      expect(await attachBrowserHolders(masked.id, A)).toBe(1);
      expect(await attachBrowserHolders(plain.id, B)).toBe(1);
      const after = async (id: string) => (await db.holder.findUniqueOrThrow({ where: { id } })).pseudonymMasked;
      expect(await after(viaBrowser.id)).toBe(true);
      expect(await after(viaThanks.id)).toBe(true);
      expect(await after(plainOne.id)).toBe(false);
    });

    it("signUp creates a masked account when asked to", async () => {
      const r = await signUp(
        { pseudonym: "Bad", email: email("mk-su"), password: "correct horse 1", ageConfirmed: true, termsAccepted: true },
        { deviceId: `dev-mk-${salt}`, locale: "fr", pseudonymMasked: true },
      );
      if (!r.ok) throw new Error("signup failed");
      userIds.push(r.userId);
      expect(await db.user.findUniqueOrThrow({ where: { id: r.userId } })).toMatchObject({ pseudonym: "Bad", pseudonymMasked: true });
    });
  });

  describe("findBrowserCurrentHolder / attachHolder", () => {
    it("finds the unattached current holder of this browser only, and attaches it once", async () => {
      batchId ||= (await db.batch.create({ data: { name: `acc-${salt}`, quantity: 3 } })).id;
      const K = "k".repeat(64) + salt;
      const me = await mkUser("fb-me");
      const h = await db.holder.create({ data: { pseudonym: "Fb", browserToken: K } });
      holderIds.push(h.id);
      const t = await db.token.create({ data: { code: generateTokenCode(), batchId } });
      tokenIds.push(t.id);
      await db.passage.create({
        data: {
          tokenId: t.id,
          receiverId: h.id,
          type: "ORIGIN",
          date: new Date("2026-06-01"),
          lat: 48.85,
          lng: 2.35,
          locationPrecision: "EXACT",
          locationLabel: "Paris",
        },
      });
      expect(await findBrowserCurrentHolder(t.id, K)).toEqual({ id: h.id, pseudonym: "Fb", pseudonymMasked: false });
      expect(await findBrowserCurrentHolder(t.id, "z".repeat(64) + salt)).toBeNull();
      expect(await attachHolder(me.id, h.id, "z".repeat(64) + salt)).toBe(false);
      expect(await attachHolder(me.id, h.id, K)).toBe(true);
      expect(await findBrowserCurrentHolder(t.id, K)).toBeNull();
    });
  });
});
