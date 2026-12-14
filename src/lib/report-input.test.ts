import { describe, expect, it } from "vitest";
import { reportInputSchema, reportMissing } from "./report-input";

const base = { storyId: "s1", reason: "OTHER" as const, explanation: "Une explication ok" };

describe("reportInputSchema", () => {
  it("trims the explanation before measuring it", () => {
    expect(reportInputSchema.safeParse({ ...base, explanation: "   court    " }).success).toBe(false);
    expect(reportInputSchema.safeParse({ ...base, explanation: "Dix carac." }).success).toBe(true);
    expect(reportInputSchema.safeParse({ ...base, explanation: "x".repeat(1001) }).success).toBe(false);
  });

  it("normalizes and validates the email", () => {
    expect(reportInputSchema.parse({ ...base, email: " Bob@Mail.FR " }).email).toBe("bob@mail.fr");
    expect(reportInputSchema.safeParse({ ...base, email: "nope" }).success).toBe(false);
    expect(reportInputSchema.safeParse({ ...base, email: "" }).success).toBe(true);
  });
});

describe("reportMissing", () => {
  it("lists what is missing in order", () => {
    expect(reportMissing({ reasonOk: false, explanationOk: false, emailOk: false, needsEmail: true })).toEqual([
      "reason",
      "explanation",
      "email",
    ]);
    expect(reportMissing({ reasonOk: false, explanationOk: false, emailOk: false, needsEmail: false })).toEqual([
      "reason",
      "explanation",
    ]);
  });
});
