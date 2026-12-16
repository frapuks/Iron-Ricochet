import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { lookupTokenCode } from "./lookup";
import { LOOKUP_LIMIT } from "./lookup-limit";

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("lookupTokenCode", () => {
  const prefix = `test-lookup-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let counter = 0;
  const newDevice = () => `${prefix}-${counter++}`;
  const batchName = `lookup-test-${prefix}`;
  const existing = "KKUP-TEST-2345";
  const unknown = (i: number) => `UNKN-${"ABCDEFGHJKMNPQRSTUVWXYZ"[i]}222-2345`;

  beforeAll(async () => {
    const batch = await db.batch.create({ data: { name: batchName, quantity: 1 } });
    await db.token.create({ data: { code: existing, batchId: batch.id } });
  });

  afterAll(async () => {
    await db.tokenLookupFailure.deleteMany({ where: { deviceId: { startsWith: prefix } } });
    await db.token.deleteMany({ where: { code: existing } });
    await db.batch.deleteMany({ where: { name: batchName } });
  });

  it("finds an existing token typed in lowercase and returns the canonical code", async () => {
    const result = await lookupTokenCode("kkup test2345", newDevice());
    expect(result).toEqual({ ok: true, code: existing });
  });

  it("refuses a malformed code without recording a failure", async () => {
    const device = newDevice();
    expect(await lookupTokenCode("KKUP-TEST-234O", device)).toEqual({ ok: false, reason: "malformed" });
    expect(await lookupTokenCode("0000-0000-0000", device)).toEqual({ ok: false, reason: "malformed" });
    expect(await db.tokenLookupFailure.count({ where: { deviceId: device } })).toBe(0);
  });

  it("records unknown codes, blocks at the 10th, then refuses even an existing code", async () => {
    const device = newDevice();
    for (let i = 1; i < LOOKUP_LIMIT; i++) {
      expect(await lookupTokenCode(unknown(i), device)).toEqual({ ok: false, reason: "notFound" });
    }
    const tenth = await lookupTokenCode(unknown(LOOKUP_LIMIT), device);
    expect(tenth.ok).toBe(false);
    if (tenth.ok || tenth.reason !== "blocked") throw new Error("expected blocked");
    expect(tenth.until.getTime()).toBeGreaterThan(Date.now());

    const valid = await lookupTokenCode(existing, device);
    expect(valid).toMatchObject({ ok: false, reason: "blocked" });
  });

  it("tells a blocked device it is blocked, even for a code no token can hold", async () => {
    const device = newDevice();
    for (let i = 1; i <= LOOKUP_LIMIT; i++) await lookupTokenCode(unknown(i), device);
    expect(await lookupTokenCode("0000-0000-0000", device)).toMatchObject({ ok: false, reason: "blocked" });
  });
});
