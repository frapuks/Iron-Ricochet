"use server";

import { revalidatePath } from "next/cache";
import { batchInputSchema, type BatchInput } from "@/lib/batch-input";
import { isAdminUser } from "@/server/admin-guard";
import { createBatch } from "@/server/batches";
import { getCurrentUser } from "@/server/current-user";

export type CreateBatchResult = { ok: true; id: string } | { ok: false };

export async function createBatchAction(input: BatchInput): Promise<CreateBatchResult> {
  if (!isAdminUser(await getCurrentUser())) return { ok: false };

  const parsed = batchInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false };

  const { id } = await createBatch(parsed.data);
  revalidatePath("/admin/tokens");
  return { ok: true, id };
}
