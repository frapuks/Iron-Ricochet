// @vitest-environment node
import { describe, expect, it } from "vitest";
import { generateBrowserKey, hashBrowserKey, isValidBrowserKey } from "./holder-key";

describe("holder key", () => {
  it("generates valid, distinct keys", () => {
    const a = generateBrowserKey();
    const b = generateBrowserKey();
    expect(a).toHaveLength(43);
    expect(isValidBrowserKey(a)).toBe(true);
    expect(a).not.toBe(b);
  });

  it("rejects malformed keys", () => {
    const ok = generateBrowserKey();
    expect(isValidBrowserKey("")).toBe(false);
    expect(isValidBrowserKey(ok.slice(0, 42))).toBe(false);
    expect(isValidBrowserKey(ok + "A")).toBe(false);
    expect(isValidBrowserKey("a".repeat(42) + "+")).toBe(false);
    expect(isValidBrowserKey("a".repeat(42) + "/")).toBe(false);
    expect(isValidBrowserKey("a".repeat(42) + "=")).toBe(false);
    expect(isValidBrowserKey(undefined)).toBe(false);
    expect(isValidBrowserKey(42)).toBe(false);
  });

  it("hashes with SHA-256 hex", async () => {
    expect(await hashBrowserKey("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});
