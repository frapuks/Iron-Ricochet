import { describe, expect, it } from "vitest";
import { batchInputSchema } from "./batch-input";

describe("batchInputSchema", () => {
  it("accepts a valid input and trims the name", () => {
    expect(batchInputSchema.parse({ name: "  Marché  ", quantity: "25" })).toEqual({ name: "Marché", quantity: 25 });
  });
  it("accepts the bounds 1 and 1000", () => {
    expect(batchInputSchema.safeParse({ name: "a", quantity: 1 }).success).toBe(true);
    expect(batchInputSchema.safeParse({ name: "a", quantity: 1000 }).success).toBe(true);
  });
  it("rejects 0, 1001, fractions and an empty name", () => {
    expect(batchInputSchema.safeParse({ name: "a", quantity: 0 }).success).toBe(false);
    expect(batchInputSchema.safeParse({ name: "a", quantity: 1001 }).success).toBe(false);
    expect(batchInputSchema.safeParse({ name: "a", quantity: 1.5 }).success).toBe(false);
    expect(batchInputSchema.safeParse({ name: "   ", quantity: 5 }).success).toBe(false);
    expect(batchInputSchema.safeParse({ name: "a".repeat(81), quantity: 5 }).success).toBe(false);
  });
});
