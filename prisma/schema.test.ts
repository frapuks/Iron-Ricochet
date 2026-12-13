import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("database schema", () => {
  const prefix = `test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const db = run
    ? new PrismaClient({
        adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
      })
    : (undefined as unknown as PrismaClient);

  async function createBatch() {
    return db.batch.create({ data: { name: `${prefix}-batch`, quantity: 1 } });
  }

  async function createPassage() {
    const batch = await createBatch();
    const token = await db.token.create({
      data: { code: `${prefix}-${Math.random()}`, batchId: batch.id },
    });
    const receiver = await db.holder.create({ data: { pseudonym: `${prefix}-r` } });
    const passage = await db.passage.create({
      data: {
        tokenId: token.id,
        receiverId: receiver.id,
        type: "GOOD_DEED",
        date: new Date("2026-01-15"),
        lat: 48.85,
        lng: 2.35,
        locationPrecision: "CITY",
        locationLabel: "Paris",
      },
    });
    return { passage, receiver };
  }

  afterAll(async () => {
    await db.story.deleteMany({ where: { text: { startsWith: prefix } } });
    await db.passage.deleteMany({ where: { token: { code: { startsWith: prefix } } } });
    await db.token.deleteMany({ where: { code: { startsWith: prefix } } });
    await db.batch.deleteMany({ where: { name: { startsWith: prefix } } });
    await db.holder.deleteMany({ where: { pseudonym: { startsWith: prefix } } });
    await db.user.deleteMany({ where: { email: { startsWith: prefix } } });
    await db.$disconnect();
  });

  it("rejects two tokens with the same code", async () => {
    const batch = await createBatch();
    const code = `${prefix}-dup`;
    await db.token.create({ data: { code, batchId: batch.id } });
    await expect(db.token.create({ data: { code, batchId: batch.id } })).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("rejects two receiver stories on the same passage", async () => {
    const { passage, receiver } = await createPassage();
    const data = {
      passageId: passage.id,
      authorId: receiver.id,
      authorRole: "RECEIVER" as const,
      text: `${prefix}-story`,
      language: "fr" as const,
    };
    await db.story.create({ data });
    await expect(db.story.create({ data })).rejects.toMatchObject({ code: "P2002" });
  });

  it("keeps the passage when its holder's user is deleted", async () => {
    const { passage, receiver } = await createPassage();
    const user = await db.user.create({
      data: { email: `${prefix}@example.com`, passwordHash: "x", pseudonym: `${prefix}-u` },
    });
    await db.holder.update({ where: { id: receiver.id }, data: { userId: user.id } });
    await db.user.delete({ where: { id: user.id } });
    const holder = await db.holder.findUniqueOrThrow({ where: { id: receiver.id } });
    expect(holder.userId).toBeNull();
    expect(await db.passage.findUnique({ where: { id: passage.id } })).not.toBeNull();
  });
});
