"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { isAdminAuthorized } from "@/lib/admin-auth";
import { batchInputSchema, type BatchInput } from "@/lib/batch-input";
import { createBatch } from "@/server/batches";

export type CreateBatchResult = { ok: true; id: string } | { ok: false };

export async function createBatchAction(input: BatchInput): Promise<CreateBatchResult> {
  // Server actions are POSTs to the page URL, which the proxy already protects;
  // checking again keeps the action safe if the proxy matcher ever changes.
  if (!isAdminAuthorized((await headers()).get("authorization"), process.env)) return { ok: false };

  const parsed = batchInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false };

  const { id } = await createBatch(parsed.data);
  revalidatePath("/admin/tokens");
  return { ok: true, id };
}
