import { describe, expect, it } from "vitest";
import { claimInputSchema, storyTextSchema } from "./story-input";

const valid = {
  pseudonym: "Alice",
  text: "Merci beaucoup",
  date: "2026-12-13",
  precision: "EXACT" as const,
  lat: 48.85,
  lng: 2.35,
  locationLabel: "Paris",
  consent: false,
  ageConfirmed: true as const,
};

describe("claimInputSchema", () => {
  it("accepts a valid input", () => {
    expect(claimInputSchema.safeParse(valid).success).toBe(true);
  });
  it("refuses a too short text after trimming", () => {
    expect(storyTextSchema.safeParse("  ab ").success).toBe(false);
  });
  it("refuses a text over 1000 characters", () => {
    expect(storyTextSchema.safeParse("a".repeat(1001)).success).toBe(false);
    expect(storyTextSchema.safeParse("a".repeat(1000)).success).toBe(true);
  });
  it("refuses a pseudonym over 40 characters", () => {
    expect(claimInputSchema.safeParse({ ...valid, pseudonym: "a".repeat(41) }).success).toBe(false);
  });
  it("accepts an unticked age box: only a claim without an account needs it (checked by claimToken)", () => {
    expect(claimInputSchema.safeParse({ ...valid, ageConfirmed: false }).success).toBe(true);
  });
  it("refuses a latitude out of range", () => {
    expect(claimInputSchema.safeParse({ ...valid, lat: 91 }).success).toBe(false);
  });
  it("refuses dates that do not exist", () => {
    for (const date of ["2026-02-30", "2026-13-01", "2026-12-00"]) {
      expect(claimInputSchema.safeParse({ ...valid, date }).success).toBe(false);
    }
    expect(claimInputSchema.safeParse({ ...valid, date: "2028-02-29" }).success).toBe(true);
  });
});
