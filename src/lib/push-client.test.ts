import { describe, expect, it } from "vitest";
import { urlBase64ToUint8Array } from "./push-client";

describe("urlBase64ToUint8Array", () => {
  it("decodes a 65-byte uncompressed P-256 key", () => {
    const bytes = new Uint8Array(65).map((_, i) => (i === 0 ? 4 : (i * 7) % 256));
    const s = Buffer.from(bytes).toString("base64url");
    expect(s).not.toContain("=");
    const out = urlBase64ToUint8Array(s);
    expect(out).toHaveLength(65);
    expect(out[0]).toBe(4);
    expect(Array.from(out)).toEqual(Array.from(bytes));
  });
});
