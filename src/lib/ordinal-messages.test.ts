import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";

const code = "4F7K-2QXM-H8TB";

describe("thanks.ordinal", () => {
  const frT = createTranslator({ locale: "fr", messages: fr, namespace: "thanks" });
  const enT = createTranslator({ locale: "en", messages: en, namespace: "thanks" });

  it("formats French ordinals", () => {
    expect(frT("ordinal", { n: 1, code })).toBe(`C'est le 1er passage du jeton ${code}.`);
    expect(frT("ordinal", { n: 2, code })).toContain("le 2e passage");
    expect(frT("ordinal", { n: 13, code })).toContain("le 13e passage");
  });

  it("formats English ordinals", () => {
    expect(enT("ordinal", { n: 1, code })).toBe(`This is the 1st passage of token ${code}.`);
    expect(enT("ordinal", { n: 2, code })).toContain("the 2nd passage");
    expect(enT("ordinal", { n: 3, code })).toContain("the 3rd passage");
    expect(enT("ordinal", { n: 13, code })).toContain("the 13th passage");
  });
});
