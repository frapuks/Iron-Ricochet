import { describe, expect, it } from "vitest";
import { getAppUrl, tokenUrl } from "./app-url";

describe("getAppUrl", () => {
  it("strips trailing slashes", () => {
    expect(getAppUrl({ APP_URL: "https://r.example//" })).toBe("https://r.example");
  });
  it("defaults to localhost outside production", () => {
    expect(getAppUrl({ NODE_ENV: "development" })).toBe("http://localhost:3000");
    expect(getAppUrl({})).toBe("http://localhost:3000");
  });
  it("throws in production without APP_URL", () => {
    expect(() => getAppUrl({ NODE_ENV: "production" })).toThrow(/APP_URL/);
  });
});

describe("tokenUrl", () => {
  it("builds the QR content", () => {
    expect(tokenUrl("4F7K-2QXM-H8TB", { APP_URL: "https://r.example/" })).toBe(
      "https://r.example/j/4F7K-2QXM-H8TB?scan=1",
    );
  });
});
