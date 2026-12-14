import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";
import {
  findUnsubscribe,
  getTokenAlerts,
  hasReceivedToken,
  listTokenAlerts,
  setTokenAlert,
  stopEmailAlerts,
} from "./alerts";

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("token alerts", () => {
  const salt = Math.random().toString(36).slice(2, 10);
  const userIds: string[] = [];
  const holderIds: string[] = [];
  let batchId = "";
  let code = "";
  let tokenId = "";
  let holder = "";
  let unverified = "";
  let stranger = "";

  async function mkUser(tag: string, emailVerified: boolean) {
    const u = await db.user.create({
      data: { email: `${tag}-${salt}@test.local`, passwordHash: "x", pseudonym: tag, emailVerified },
    });
    userIds.push(u.id);
    return u.id;
  }
  async function receive(userId: string) {
    const h = await db.holder.create({ data: { pseudonym: "H", userId } });
    holderIds.push(h.id);
    await db.passage.create({
      data: {
        tokenId,
        receiverId: h.id,
        type: "GOOD_DEED",
        date: new Date("2026-12-01T00:00:00Z"),
        lat: 45,
        lng: 4,
        locationPrecision: "CITY",
        locationLabel: "Lyon",
      },
    });
  }

  beforeAll(async () => {
    batchId = (await db.batch.create({ data: { name: `alerts-${salt}`, quantity: 0 } })).id;
    code = generateTokenCode();
    tokenId = (await db.token.create({ data: { code, batchId } })).id;
    holder = await mkUser("al-h", true);
    unverified = await mkUser("al-u", false);
    stranger = await mkUser("al-s", true);
    await receive(holder);
    await receive(unverified);
  });

  afterAll(async () => {
    await db.tokenSubscription.deleteMany({ where: { tokenId } });
    await db.passage.deleteMany({ where: { tokenId } });
    await db.token.deleteMany({ where: { batchId } });
    await db.batch.delete({ where: { id: batchId } });
    await db.holder.deleteMany({ where: { id: { in: holderIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("tells who received the token", async () => {
    expect(await hasReceivedToken(holder, tokenId)).toBe(true);
    expect(await hasReceivedToken(stranger, tokenId)).toBe(false);
  });

  it("refuses a stranger and an unknown code", async () => {
    expect(await setTokenAlert(stranger, code, "push", true)).toEqual({ ok: false, reason: "notHolder" });
    expect(await setTokenAlert(holder, "2222-2222-2222", "push", true)).toEqual({ ok: false, reason: "notFound" });
    expect(await setTokenAlert(holder, "nope", "push", true)).toEqual({ ok: false, reason: "notFound" });
    expect(await db.tokenSubscription.count({ where: { userId: stranger } })).toBe(0);
  });

  it("creates the row lazily with a 43-character key that survives toggling", async () => {
    expect(await getTokenAlerts(holder, tokenId)).toEqual({ push: false, email: false });
    const on = await setTokenAlert(holder, code.toLowerCase().replaceAll("-", ""), "email", true);
    expect(on).toEqual({ ok: true, alerts: { push: false, email: true } });
    const first = await db.tokenSubscription.findUniqueOrThrow({ where: { userId_tokenId: { userId: holder, tokenId } } });
    expect(first.unsubscribeKey).toHaveLength(43);
    await setTokenAlert(holder, code, "email", false);
    await setTokenAlert(holder, code, "email", true);
    const second = await db.tokenSubscription.findUniqueOrThrow({ where: { userId_tokenId: { userId: holder, tokenId } } });
    expect(second.unsubscribeKey).toBe(first.unsubscribeKey);
  });

  it("lists alerts by token code", async () => {
    const map = await listTokenAlerts(holder);
    expect(map.get(code)).toEqual({ push: false, email: true });
    expect((await listTokenAlerts(stranger)).size).toBe(0);
  });

  it("refuses email on for an unverified address but lets it be turned off", async () => {
    expect(await setTokenAlert(unverified, code, "email", true)).toEqual({ ok: false, reason: "unverified" });
    expect(await setTokenAlert(unverified, code, "email", false)).toEqual({
      ok: true,
      alerts: { push: false, email: false },
    });
    expect(await setTokenAlert(unverified, code, "push", true)).toEqual({
      ok: true,
      alerts: { push: true, email: false },
    });
  });

  it("findUnsubscribe reads only; stopEmailAlerts turns email off and keeps push", async () => {
    await setTokenAlert(holder, code, "push", true);
    const key = (await db.tokenSubscription.findUniqueOrThrow({ where: { userId_tokenId: { userId: holder, tokenId } } }))
      .unsubscribeKey;
    expect(await findUnsubscribe(key)).toEqual({ code, email: true });
    expect(await getTokenAlerts(holder, tokenId)).toEqual({ push: true, email: true });
    expect(await stopEmailAlerts(key)).toEqual({ ok: true, code });
    expect(await getTokenAlerts(holder, tokenId)).toEqual({ push: true, email: false });
    expect(await findUnsubscribe(key)).toEqual({ code, email: false });
  });

  it("answers { ok: false } for an unknown key", async () => {
    expect(await stopEmailAlerts("nope")).toEqual({ ok: false });
    expect(await findUnsubscribe("nope")).toBeNull();
  });
});
