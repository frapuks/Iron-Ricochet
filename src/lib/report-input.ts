import { z } from "zod";
import { emailSchema } from "./auth-input";

export const REPORT_REASONS = ["CONCERNS_ME", "INAPPROPRIATE", "PSEUDONYM_INAPPROPRIATE", "ABUSIVE_CLAIM", "OTHER"] as const;
export type ReportReasonKey = (typeof REPORT_REASONS)[number];

export const EXPLANATION_MIN = 10;
export const EXPLANATION_MAX = 1000;

export const reportInputSchema = z.object({
  storyId: z.string().min(1).max(64),
  reason: z.enum(REPORT_REASONS),
  explanation: z.string().trim().min(EXPLANATION_MIN).max(EXPLANATION_MAX),
  email: z.union([z.literal(""), emailSchema]).optional(),
});

export type ReportInput = z.input<typeof reportInputSchema>;
export type ReportData = z.output<typeof reportInputSchema>;

/** What still blocks the send button, in display order. */
export function reportMissing(s: Record<string, boolean>): ("reason" | "explanation" | "email")[] {
  const out: ("reason" | "explanation" | "email")[] = [];
  if (!s.reasonOk) out.push("reason");
  if (!s.explanationOk) out.push("explanation");
  if (s.needsEmail && !s.emailOk) out.push("email");
  return out;
}
