import { describe, expect, it } from "vitest";
import { generateSessionToken, shouldRefreshSessionCookie } from "./session-cookie";

describe("shouldRefreshSessionCookie", () => {
  const valid = generateSessionToken();
  it("refreshes on GET with a well-formed value", () => {
    expect(shouldRefreshSessionCookie("GET", valid)).toBe(true);
  });
  it("does not otherwise", () => {
    expect(shouldRefreshSessionCookie("POST", valid)).toBe(false);
    expect(shouldRefreshSessionCookie("GET", "short")).toBe(false);
    expect(shouldRefreshSessionCookie("GET", undefined)).toBe(false);
  });
});
