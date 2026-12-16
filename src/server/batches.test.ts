import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { createBatch, getBatch, listBatches } from "./batches";

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("batches", () => {
  const ids: string[] = [];

  afterAll(async () => {
    await db.token.deleteMany({ where: { batchId: { in: ids } } });
    await db.batch.deleteMany({ where: { id: { in: ids } } });
  });

  it("creates a batch with exactly quantity unique, well-formed tokens", async () => {
    const { id } = await createBatch({ name: "Test", quantity: 25 });
    ids.push(id);
    const tokens = await db.token.findMany({ where: { batchId: id } });
    expect(tokens).toHaveLength(25);
    expect(new Set(tokens.map((t) => t.code)).size).toBe(25);
    for (const t of tokens) expect(t.code).toMatch(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
    expect(tokens.every((t) => t.status === "ACTIVE")).toBe(true);
  });

  it("regenerates colliding codes until the count is exact", async () => {
    const seed = await createBatch({ name: "Seed", quantity: 1 });
    ids.push(seed.id);
    const existing = await db.token.findFirstOrThrow({ where: { batchId: seed.id } });
    const codes = [existing.code, existing.code, "AAAA-AAAA-AAAA", "BBBB-BBBB-BBBB", "CCCC-CCCC-CCCC"];
    let i = 0;
    const { id } = await createBatch({ name: "Collide", quantity: 3 }, () => codes[i++] ?? "DDDD-DDDD-DDDD");
    ids.push(id);
    const created = (await db.token.findMany({ where: { batchId: id } })).map((t) => t.code);
    expect(created).toHaveLength(3);
    expect(new Set(created).size).toBe(3);
    expect(created).not.toContain(existing.code);
    expect(await db.token.count({ where: { code: existing.code } })).toBe(1);
  });

  it("lists batches, newest first, with quantity", async () => {
    const a = await createBatch({ name: "List A", quantity: 2 });
    const b = await createBatch({ name: "List B", quantity: 3 });
    ids.push(a.id, b.id);
    const list = await listBatches();
    const ia = list.findIndex((x) => x.id === a.id);
    const ib = list.findIndex((x) => x.id === b.id);
    expect(ib).toBeLessThan(ia);
    expect(list[ib]).toMatchObject({ name: "List B", quantity: 3 });
    expect(list[ib].createdAt).toBeInstanceOf(Date);
  });

  it("returns a batch with its tokens in code order, and null for an unknown id", async () => {
    const { id } = await createBatch({ name: "Detail", quantity: 3 });
    ids.push(id);
    const batch = await getBatch(id);
    expect(batch).toMatchObject({ id, name: "Detail", quantity: 3 });
    const codes = batch!.tokens.map((t) => t.code);
    expect(codes).toEqual([...codes].sort());
    expect(batch!.tokens.every((t) => t.passages === 0 && t.currentCity === null && t.status === "ACTIVE")).toBe(true);
    expect(await getBatch("missing-batch-id")).toBeNull();
  });
});
