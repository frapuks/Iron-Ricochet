import { describe, expect, it } from "vitest";
import { isValidDeviceId, shouldUseSecureCookie } from "./device-cookie";

describe("shouldUseSecureCookie", () => {
  it("is true for an https APP_URL", () => {
    expect(shouldUseSecureCookie({ APP_URL: "https://ricochet.example", NODE_ENV: "development" })).toBe(true);
  });
  it("is false for an http APP_URL, even in production", () => {
    expect(shouldUseSecureCookie({ APP_URL: "http://127.0.0.1:3000", NODE_ENV: "production" })).toBe(false);
  });
  it("falls back to NODE_ENV when APP_URL is unset", () => {
    expect(shouldUseSecureCookie({ NODE_ENV: "production" })).toBe(true);
    expect(shouldUseSecureCookie({ NODE_ENV: "development" })).toBe(false);
  });
});

describe("isValidDeviceId", () => {
  it("accepts UUIDs in any case", () => {
    expect(isValidDeviceId("450e79bd-a3b7-4152-8ce1-c4b4135a468b")).toBe(true);
    expect(isValidDeviceId("450E79BD-A3B7-4152-8CE1-C4B4135A468B")).toBe(true);
  });
  it("rejects malformed values", () => {
    for (const v of ["abc", "", undefined, null, "450e79bd-a3b7-4152-8ce1-c4b4135a468bx", "450e79bda3b741528ce1c4b4135a468b"]) {
      expect(isValidDeviceId(v)).toBe(false);
    }
  });
});
