import { z } from "zod";

// Client-safe (no server imports): shared by the admin form and the server action.
// Messages are i18n keys, translated by the form.
export const batchInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "admin.batch.nameRequired")
    .max(80, "admin.batch.nameTooLong"),
  quantity: z.coerce
    .number("admin.batch.quantityRange")
    .int("admin.batch.quantityRange")
    .min(1, "admin.batch.quantityRange")
    .max(1000, "admin.batch.quantityRange"),
});

export type BatchErrorKey = "admin.batch.nameRequired" | "admin.batch.nameTooLong" | "admin.batch.quantityRange";

const BATCH_ERROR_KEYS: readonly string[] = ["admin.batch.nameRequired", "admin.batch.nameTooLong", "admin.batch.quantityRange"];

export function isBatchErrorKey(v: string): v is BatchErrorKey {
  return BATCH_ERROR_KEYS.includes(v);
}

export type BatchInput = z.input<typeof batchInputSchema>;
export type BatchData = z.output<typeof batchInputSchema>;
