import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

describe("safeNext", () => {
  it.each(["/j/4F7K-2QXM-H8TB/claim?scan=1", "/%2F%2Fevil.com"])("keeps %s", (p) => {
    expect(safeNext(p)).toBe(p);
  });

  it.each(["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "", 42, "/a\n"])(
    "falls back for %j",
    (raw) => {
      expect(safeNext(raw)).toBe("/tokens");
    },
  );

  it("uses the given fallback", () => {
    expect(safeNext(undefined, "/account")).toBe("/account");
  });

  it("refuses over-long paths", () => {
    expect(safeNext("/" + "a".repeat(512))).toBe("/tokens");
  });
});
