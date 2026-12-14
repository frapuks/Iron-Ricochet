import { db } from "@/lib/db";

export const LOOKUP_LIMIT = 10;
export const LOOKUP_WINDOW_MS = 3_600_000;

export type LookupBlock = { blocked: false } | { blocked: true; until: Date };

/** Blocked once the device has LOOKUP_LIMIT failures within the sliding window. */
export async function getLookupBlock(
  deviceId: string,
  now: Date = new Date(),
): Promise<LookupBlock> {
  const since = new Date(now.getTime() - LOOKUP_WINDOW_MS);
  const failures = await db.tokenLookupFailure.findMany({
    where: { deviceId, createdAt: { gt: since } },
    orderBy: { createdAt: "desc" },
    take: LOOKUP_LIMIT,
    select: { createdAt: true },
  });
  if (failures.length < LOOKUP_LIMIT) return { blocked: false };
  // The block lifts when the oldest failure of the window expires.
  const oldest = failures[failures.length - 1].createdAt;
  return { blocked: true, until: new Date(oldest.getTime() + LOOKUP_WINDOW_MS) };
}

/**
 * Records a failure and purges every expired row of every device in the same
 * transaction, so the table stays bounded even when clients drop the device cookie.
 */
export async function recordLookupFailure(
  deviceId: string,
  now: Date = new Date(),
): Promise<void> {
  const since = new Date(now.getTime() - LOOKUP_WINDOW_MS);
  await db.$transaction(async (tx) => {
    await tx.tokenLookupFailure.deleteMany({ where: { createdAt: { lte: since } } });
    await tx.tokenLookupFailure.create({ data: { deviceId, createdAt: now } });
  });
}
