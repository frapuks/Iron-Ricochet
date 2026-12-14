import { describe, expect, it } from "vitest";
import { maskEmail } from "./mask-email";

describe("maskEmail", () => {
  it("keeps the first character and the domain", () => {
    expect(maskEmail("camille.r@mail.fr")).toBe("c***@mail.fr");
    expect(maskEmail("a@b.fr")).toBe("a***@b.fr");
  });
});
