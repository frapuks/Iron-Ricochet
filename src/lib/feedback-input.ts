import { z } from "zod";

// Client-safe: shared by the account « Écris-nous » form and its server action.
export const FEEDBACK_KINDS = ["bug", "idea", "other"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];
export const FEEDBACK_MAX = 4000;

export const feedbackInputSchema = z.object({
  kind: z.enum(FEEDBACK_KINDS),
  message: z.string().trim().min(1).max(FEEDBACK_MAX),
});

export type FeedbackInput = z.input<typeof feedbackInputSchema>;
