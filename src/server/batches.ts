import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";

/** Creates a batch and exactly `quantity` tokens with unique codes, in one transaction. */
export async function createBatch(
  input: { name: string; quantity: number },
  generateCode: () => string = generateTokenCode,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const batch = await tx.batch.create({
      data: { name: input.name, quantity: input.quantity },
      select: { id: true },
    });

    let created = 0;
    while (created < input.quantity) {
      const missing = input.quantity - created;
      // Unique within the attempt; collisions with existing rows are skipped by the DB.
      const codes = new Set<string>();
      while (codes.size < missing) codes.add(generateCode());
      const result = await tx.token.createMany({
        data: [...codes].map((code) => ({ code, batchId: batch.id })),
        skipDuplicates: true,
      });
      created += result.count;
    }
    return { id: batch.id };
  });
}

export async function listBatches(): Promise<
  { id: string; name: string; quantity: number; createdAt: Date }[]
> {
  return db.batch.findMany({
    select: { id: true, name: true, quantity: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
}

export type BatchTokenRow = {
  code: string;
  status: "ACTIVE" | "LOST" | "RETIRED";
  passages: number;
  /** Place of the latest passage; null for a token nobody has claimed yet. */
  currentCity: string | null;
};

/** One batch and its tokens (in code order), for the admin; null when the batch does not exist. */
export async function getBatch(
  id: string,
): Promise<{ id: string; name: string; quantity: number; createdAt: Date; tokens: BatchTokenRow[] } | null> {
  const batch = await db.batch.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      quantity: true,
      createdAt: true,
      tokens: {
        select: {
          code: true,
          status: true,
          _count: { select: { passages: { where: { disputed: false } } } },
          passages: {
            where: { disputed: false },
            select: { locationLabel: true },
            orderBy: [{ date: "desc" }, { createdAt: "desc" }],
            take: 1,
          },
        },
        orderBy: { code: "asc" },
      },
    },
  });
  if (!batch) return null;
  return {
    id: batch.id,
    name: batch.name,
    quantity: batch.quantity,
    createdAt: batch.createdAt,
    tokens: batch.tokens.map((t) => ({
      code: t.code,
      status: t.status,
      passages: t._count.passages,
      currentCity: t.passages[0]?.locationLabel ?? null,
    })),
  };
}
