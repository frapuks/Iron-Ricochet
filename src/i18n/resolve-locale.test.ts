import { describe, expect, it } from "vitest";
import { resolveLocale } from "./resolve-locale";

describe("resolveLocale", () => {
  it.each([
    ["en", null, "en"],
    ["fr", "en-US,en;q=0.9", "fr"],
    ["xx", "en-GB,en;q=0.9", "en"],
    [undefined, "en-GB,en;q=0.9", "en"],
    [undefined, "de-DE,de;q=0.9,en;q=0.8", "en"],
    [undefined, "de-DE,de;q=0.9", "fr"],
    [undefined, "fr-CA", "fr"],
    [undefined, "*", "fr"],
    [undefined, "", "fr"],
    [undefined, null, "fr"],
    [undefined, ";;;q=abc,,", "fr"],
  ])("cookie %s + Accept-Language %s -> %s", (cookie, header, expected) => {
    expect(resolveLocale(cookie, header)).toBe(expected);
  });
});
