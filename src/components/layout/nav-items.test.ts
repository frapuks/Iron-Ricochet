import { describe, expect, it } from "vitest";
import { isNavItemActive, NAV_ITEMS } from "./nav-items";

describe("nav items", () => {
  it.each([
    ["/", "/", true],
    ["/tokens", "/", false],
    ["/tokens", "/tokens", true],
    ["/account/settings", "/account", true],
    ["/accounting", "/account", false],
  ])("isNavItemActive(%s, %s) = %s", (p, h, e) => expect(isNavItemActive(p, h)).toBe(e));

  it("has 5 items with scan in the middle", () => {
    expect(NAV_ITEMS.map((i) => i.key)).toEqual(["home", "tokens", "scan", "notifications", "account"]);
    expect(NAV_ITEMS[2].central).toBe(true);
  });
});
