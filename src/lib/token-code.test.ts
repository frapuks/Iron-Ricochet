import { describe, expect, it } from "vitest";
import {
  codeBoxesValue,
  generateTokenCode,
  normalizeTokenCode,
  parseScannedText,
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
    ["4F7K\u20132QXM\u2014H8TB", "4F7K-2QXM-H8TB"],
    ["4F7K-2QXM-H8\u00dfB", null],
    ["4F7K-2QXM-H8\u017fB", null],
    ["\u00df\u00df\u00df\u00df-2QXM-H8TB", null],
  ])("normalizeTokenCode(%j) = %j", (i, o) => {
    expect(normalizeTokenCode(i)).toBe(o);
  });
});

describe("parseScannedText", () => {
  it.each([
    ["https://ricochet.example/j/4F7K-2QXM-H8TB?scan=1", "4F7K-2QXM-H8TB"],
    ["http://localhost:3000/j/4f7k2qxmh8tb", "4F7K-2QXM-H8TB"],
    ["4F7K2QXMH8TB", "4F7K-2QXM-H8TB"],
    ["https://example.com/other", null],
    ["hello", null],
    ["https://x/j/4F7K-2QXM-H8TB/", "4F7K-2QXM-H8TB"],
    ["https://x/j/4F7K-2QXM-H8TB#x", "4F7K-2QXM-H8TB"],
    ["https://x/j/4F7K%2D2QXM%2DH8TB", "4F7K-2QXM-H8TB"],
    ["https://x/j/%zz", null],
    ["https://x/j/%E0%A4%A", null],
    ["https://x/j/4F7K-2QXM-H8TB/extra", null],
    ["", null],
    ["foo:/j/4F7K-2QXM-H8TB", null],
    ["ftp://x/j/4F7K-2QXM-H8TB", null],
  ])("parseScannedText(%j) = %j", (i, o) => {
    expect(parseScannedText(i)).toBe(o);
  });
});

describe("codeBoxesValue", () => {
  it("keeps up to 12 uppercase characters, without dashes or spaces", () => {
    expect(codeBoxesValue("4f7k-2q")).toBe("4F7K2Q");
    expect(codeBoxesValue("4f7k 2qxm h8tb 99")).toBe("4F7K2QXMH8TB");
  });

  it("keeps characters outside the alphabet, so the hint can say the code is not valid yet", () => {
    expect(codeBoxesValue("o0i1")).toBe("O0I1");
  });

  it("drops non-ASCII letters", () => {
    expect(codeBoxesValue("é4F")).toBe("4F");
  });

  it("takes the code of a pasted token link", () => {
    expect(codeBoxesValue("https://ricochet.example/j/4f7k-2qxm-h8tb")).toBe("4F7K2QXMH8TB");
  });
});
