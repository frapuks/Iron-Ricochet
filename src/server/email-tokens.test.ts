import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  consumeEmailToken,
  emailLink,
  isEmailTokenValid,
  issueEmailToken,
} from "./email-tokens";

const run = Boolean(process.env.DATABASE_URL);
const MIN = 60_000;

describe.skipIf(!run)("email tokens", () => {
  const salt = Math.random().toString(36).slice(2, 10);
  const userIds: string[] = [];

  async function mkUser() {
    const u = await db.user.create({
      data: { email: `etok-${salt}-${userIds.length}@test.local`, passwordHash: "x", pseudonym: "Etok" },
    });
    userIds.push(u.id);
    return u;
  }

  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("consumes a token once", async () => {
    const u = await mkUser();
    const raw = await issueEmailToken(u.id, "VERIFY_EMAIL");
    expect(await consumeEmailToken(raw, "VERIFY_EMAIL")).toEqual({ userId: u.id, newEmail: null });
    expect(await consumeEmailToken(raw, "VERIFY_EMAIL")).toBeNull();
  });

  it("expires reset tokens after one hour", async () => {
    const u = await mkUser();
    const now = new Date();
    const ok = await issueEmailToken(u.id, "RESET_PASSWORD", { now });
    expect(await consumeEmailToken(ok, "RESET_PASSWORD", new Date(now.getTime() + 59 * MIN))).not.toBeNull();
    const late = await issueEmailToken(u.id, "RESET_PASSWORD", { now });
    expect(await consumeEmailToken(late, "RESET_PASSWORD", new Date(now.getTime() + 61 * MIN))).toBeNull();
  });

  it("rejects a token of another type and malformed input", async () => {
    const u = await mkUser();
    const raw = await issueEmailToken(u.id, "VERIFY_EMAIL");
    expect(await consumeEmailToken(raw, "RESET_PASSWORD")).toBeNull();
    expect(await consumeEmailToken("nope", "VERIFY_EMAIL")).toBeNull();
    expect(await isEmailTokenValid("nope", "VERIFY_EMAIL")).toBe(false);
  });

  it("invalidates the previous token when issuing a new one", async () => {
    const u = await mkUser();
    const first = await issueEmailToken(u.id, "RESET_PASSWORD");
    const second = await issueEmailToken(u.id, "RESET_PASSWORD");
    expect(await consumeEmailToken(first, "RESET_PASSWORD")).toBeNull();
    expect(await consumeEmailToken(second, "RESET_PASSWORD")).not.toBeNull();
  });

  it("lets exactly one of two concurrent consumes win", async () => {
    const u = await mkUser();
    const raw = await issueEmailToken(u.id, "RESET_PASSWORD");
    const results = await Promise.all([
      consumeEmailToken(raw, "RESET_PASSWORD"),
      consumeEmailToken(raw, "RESET_PASSWORD"),
    ]);
    expect(results.filter((r) => r !== null)).toHaveLength(1);
  });

  it("round-trips newEmail", async () => {
    const u = await mkUser();
    const raw = await issueEmailToken(u.id, "CHANGE_EMAIL", { newEmail: "new@test.local" });
    expect(await consumeEmailToken(raw, "CHANGE_EMAIL")).toEqual({ userId: u.id, newEmail: "new@test.local" });
  });

  it("isEmailTokenValid does not consume", async () => {
    const u = await mkUser();
    const raw = await issueEmailToken(u.id, "RESET_PASSWORD");
    expect(await isEmailTokenValid(raw, "RESET_PASSWORD")).toBe(true);
    expect(await isEmailTokenValid(raw, "RESET_PASSWORD")).toBe(true);
    expect(await consumeEmailToken(raw, "RESET_PASSWORD")).not.toBeNull();
    expect(await isEmailTokenValid(raw, "RESET_PASSWORD")).toBe(false);
  });

  it("builds the link from the app url", () => {
    expect(emailLink("/reset-password", "tok")).toMatch(/\/reset-password\?token=tok$/);
  });
});
