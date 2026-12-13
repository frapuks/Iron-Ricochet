import { describe, expect, it } from "vitest";
import { normalizeEmail, signupInputSchema } from "./auth-input";

const valid = {
  pseudonym: "Alice",
  email: "Alice@Mail.FR",
  password: "12345678",
  ageConfirmed: true,
  termsAccepted: true,
};

describe("auth input", () => {
  it("normalizes emails", () => {
    expect(normalizeEmail("  Alice@Mail.FR ")).toBe("alice@mail.fr");
  });

  it("accepts a valid signup and lowercases the email", () => {
    const r = signupInputSchema.safeParse(valid);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.email).toBe("alice@mail.fr");
  });

  it.each([
    ["short password", { password: "1234567" }],
    ["long password", { password: "x".repeat(129) }],
    ["long pseudonym", { pseudonym: "x".repeat(41) }],
    ["age not confirmed", { ageConfirmed: false }],
    ["terms not accepted", { termsAccepted: false }],
    ["bad email", { email: "not-an-email" }],
  ])("refuses %s", (_name, patch) => {
    expect(signupInputSchema.safeParse({ ...valid, ...patch }).success).toBe(false);
  });
});
