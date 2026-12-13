import { describe, expect, it } from "vitest";
import { isAdminAuthorized } from "./admin-auth";

const env = { ADMIN_USER: "admin", ADMIN_PASSWORD: "s3cret" };
const basic = (pair: string) => `Basic ${Buffer.from(pair).toString("base64")}`;

describe("isAdminAuthorized", () => {
  it("accepts the right user and password", () => {
    expect(isAdminAuthorized(basic("admin:s3cret"), env)).toBe(true);
  });
  it("accepts a lowercase scheme and a password containing a colon", () => {
    expect(isAdminAuthorized(basic("admin:s3cret").replace("Basic", "basic"), env)).toBe(true);
    expect(isAdminAuthorized(basic("admin:a:b"), { ...env, ADMIN_PASSWORD: "a:b" })).toBe(true);
  });
  it("rejects a wrong password or user", () => {
    expect(isAdminAuthorized(basic("admin:nope"), env)).toBe(false);
    expect(isAdminAuthorized(basic("root:s3cret"), env)).toBe(false);
    expect(isAdminAuthorized(basic("admin:s3cret2"), env)).toBe(false);
  });
  it("rejects a missing header, a non-Basic scheme and malformed values", () => {
    expect(isAdminAuthorized(null, env)).toBe(false);
    expect(isAdminAuthorized("Bearer abc", env)).toBe(false);
    expect(isAdminAuthorized("Basic !!!not-base64", env)).toBe(false);
    expect(isAdminAuthorized(`Basic ${Buffer.from("nocolon").toString("base64")}`, env)).toBe(false);
  });
  it("is closed when the password is empty or missing", () => {
    expect(isAdminAuthorized(basic("admin:"), { ADMIN_USER: "admin", ADMIN_PASSWORD: "" })).toBe(false);
    expect(isAdminAuthorized(basic("admin:"), { ADMIN_USER: "admin" })).toBe(false);
    expect(isAdminAuthorized(basic(":x"), { ADMIN_PASSWORD: "x" })).toBe(false);
  });
});
