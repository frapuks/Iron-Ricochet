import { describe, expect, it } from "vitest";
import { pseudonymFromEmail } from "./pseudonym-from-email";
import { PSEUDONYM_MAX } from "./story-input";

describe("pseudonymFromEmail", () => {
  it("keeps the part before the @", () => {
    expect(pseudonymFromEmail("jean.dupont@mail.fr")).toBe("jean.dupont");
    expect(pseudonymFromEmail("  camille@exemple.org ")).toBe("camille");
  });
  it("cuts a long local part to the pseudonym limit", () => {
    const name = pseudonymFromEmail(`${"a".repeat(60)}@mail.fr`);
    expect(name).toBe("a".repeat(PSEUDONYM_MAX));
  });
  it("never returns an empty pseudonym", () => {
    expect(pseudonymFromEmail("@mail.fr")).toBe("Ricochet");
  });
});
