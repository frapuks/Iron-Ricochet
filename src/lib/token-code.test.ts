import { describe, expect, it } from "vitest";
import {
  generateTokenCode,
  normalizeTokenCode,
  parseScannedText,
  tokenCodeSchema,
} from "./token-code";

describe("generateTokenCode", () => {
  it("generates 3 dash-separated blocks of 4 alphabet chars", () => {
    for (let i = 0; i < 200; i++) {
      expect(generateTokenCode()).toMatch(
        /^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/,
      );
    }
  });

  it("never uses ambiguous characters", () => {
    for (let i = 0; i < 2000; i++) {
      expect(generateTokenCode()).not.toMatch(/[01OIL]/);
    }
  });

  it("is unbiased-safe: rejects bytes >= 248", () => {
    const bytes = [255, 248, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    let pos = 0;
    const random = (n: number) => {
      const out = new Uint8Array(n);
      for (let i = 0; i < n; i++) out[i] = bytes[pos++ % bytes.length];
      return out;
    };
    expect(generateTokenCode(random)).toBe("2345-6789-ABCD");
  });
});

describe("normalizeTokenCode", () => {
  it.each([
    ["4F7K-2QXM-H8TB", "4F7K-2QXM-H8TB"],
    ["4f7k2qxmh8tb", "4F7K-2QXM-H8TB"],
    [" 4f7k 2qxm-h8tb ", "4F7K-2QXM-H8TB"],
    ["4F7K-2QXM-H8T0", null],
    ["4F7K-2QXM", null],
    ["", null],
  ])("normalizeTokenCode(%j) = %j", (i, o) => {
    expect(normalizeTokenCode(i)).toBe(o);
  });
});

describe("tokenCodeSchema", () => {
  it("canonicalizes a valid code", () => {
    expect(tokenCodeSchema.parse("4f7k2qxmh8tb")).toBe("4F7K-2QXM-H8TB");
  });
  it("rejects a malformed code with the lookup.malformed key", () => {
    const result = tokenCodeSchema.safeParse("4F7K-2QXM-H8T0");
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe("lookup.malformed");
    }
  });
});

describe("parseScannedText", () => {
  it.each([
    ["https://ricochet.example/j/4F7K-2QXM-H8TB?scan=1", "4F7K-2QXM-H8TB"],
    ["http://localhost:3000/j/4f7k2qxmh8tb", "4F7K-2QXM-H8TB"],
    ["4F7K2QXMH8TB", "4F7K-2QXM-H8TB"],
    ["https://example.com/other", null],
    ["hello", null],
  ])("parseScannedText(%j) = %j", (i, o) => {
    expect(parseScannedText(i)).toBe(o);
  });
});
