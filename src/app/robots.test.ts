import { describe, expect, it } from "vitest";
import robots from "./robots";

describe("robots", () => {
  it("allows the site and disallows private and per-token paths", () => {
    const { rules } = robots();
    const rule = Array.isArray(rules) ? rules[0] : rules;
    expect(rule.allow).toBe("/");
    expect(rule.disallow).toEqual(
      expect.arrayContaining(["/j/", "/admin", "/api/", "/account", "/tokens", "/notifications", "/unsubscribe/", "/login", "/reset-password", "/verify-email", "/confirm-email"]),
    );
  });
});
