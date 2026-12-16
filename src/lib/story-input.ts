import { z } from "zod";

// Client-safe (no server imports): shared by the claim form and the server action.
// Messages are i18n keys, translated by the form.
export const STORY_MIN = 3;
export const STORY_MAX = 1000;
export const PSEUDONYM_MAX = 40;
export const LOCATION_LABEL_MAX = 120;

export const storyTextSchema = z
  .string()
  .trim()
  .min(STORY_MIN, "claim.errors.textTooShort")
  .max(STORY_MAX, "claim.errors.textTooLong");

export const claimInputSchema = z.object({
  pseudonym: z
    .string()
    .trim()
    .min(1, "claim.errors.pseudonymRequired")
    .max(PSEUDONYM_MAX, "claim.errors.pseudonymTooLong"),
  text: storyTextSchema,
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "claim.errors.dateInvalid")
    .refine((s) => {
      const d = new Date(`${s}T00:00:00.000Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
    }, "claim.errors.dateInvalid"),
  precision: z.enum(["EXACT", "CITY"]),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  locationLabel: z.string().trim().min(1, "claim.errors.placeRequired").max(LOCATION_LABEL_MAX),
  consent: z.boolean(),
  // Required only without an account (an account confirmed it at signup): checked by claimToken.
  ageConfirmed: z.boolean(),
});

export type ClaimInput = z.input<typeof claimInputSchema>;
export type ClaimData = z.output<typeof claimInputSchema>;
