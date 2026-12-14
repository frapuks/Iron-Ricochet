import { describe, expect, it } from "vitest";
import { displayNameOf, nameKind } from "./display-name";

describe("displayNameOf", () => {
  it("lets masked win over the pseudonym", () => {
    expect(displayNameOf({ pseudonym: "Max", pseudonymMasked: true })).toEqual({ masked: true });
  });
  it("lets masked win over null", () => {
    expect(displayNameOf({ pseudonym: null, pseudonymMasked: true })).toEqual({ masked: true });
  });
  it("keeps null for an anonymous holder", () => {
    expect(displayNameOf({ pseudonym: null, pseudonymMasked: false })).toBeNull();
  });
  it("returns the pseudonym otherwise", () => {
    expect(displayNameOf({ pseudonym: "Max", pseudonymMasked: false })).toBe("Max");
  });
});

describe("nameKind", () => {
  it("tells the three kinds apart", () => {
    expect(nameKind("Max")).toBe("named");
    expect(nameKind(null)).toBe("anonymous");
    expect(nameKind({ masked: true })).toBe("masked");
  });
});
