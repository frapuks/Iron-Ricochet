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
