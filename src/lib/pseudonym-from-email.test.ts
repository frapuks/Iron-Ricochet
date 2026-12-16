import { describe, expect, it } from "vitest";
import { pseudonymFromEmail } from "./pseudonym-from-email";
import { PSEUDONYM_MAX } from "./story-input";

describe("pseudonymFromEmail", () => {
  it("keeps the first word before the @, with a capital letter", () => {
    expect(pseudonymFromEmail("camille@exemple.org")).toBe("Camille");
    expect(pseudonymFromEmail("  jean.dupont1985@gmail.com ")).toBe("Jean");
  });

  it("leaves out what could give the address away: last name, digits, +tag", () => {
    expect(pseudonymFromEmail("marie_curie+ricochet@mail.fr")).toBe("Marie");
    expect(pseudonymFromEmail("j-dupont@mail.fr")).toBe("J");
    expect(pseudonymFromEmail("1985lea@mail.fr")).toBe("Lea");
  });

  it("cuts a long word to the pseudonym limit", () => {
    expect(pseudonymFromEmail(`${"a".repeat(60)}@mail.fr`)).toBe(`A${"a".repeat(PSEUDONYM_MAX - 1)}`);
  });

  it("never returns an empty pseudonym", () => {
    expect(pseudonymFromEmail("@mail.fr")).toBe("Ricochet");
    expect(pseudonymFromEmail("12345@mail.fr")).toBe("Ricochet");
  });
});
