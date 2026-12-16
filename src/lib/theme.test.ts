import { describe, expect, it } from "vitest";
import { isTheme, themeClass } from "./theme";

describe("theme", () => {
  it("accepts only the three choices", () => {
    expect(["system", "light", "dark"].every(isTheme)).toBe(true);
    expect(isTheme("blue")).toBe(false);
    expect(isTheme(undefined)).toBe(false);
  });
  it("puts no class for the system choice", () => {
    expect(themeClass("system")).toBeNull();
    expect(themeClass("light")).toBe("light");
    expect(themeClass("dark")).toBe("dark");
  });
});
