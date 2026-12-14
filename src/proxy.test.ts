import { describe, expect, it } from "vitest";
import { config } from "./proxy";

// The matcher is a regex group once anchored, which is how Next evaluates it for this pattern.
const matches = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);

describe("proxy matcher", () => {
  it("runs on pages", () => {
    expect(matches("/")).toBe(true);
    expect(matches("/j/4F7K-2QXM-H8TB")).toBe(true);
  });
  it("skips /api/places so cookie-less clients keep a null device id and share one bucket", () => {
    expect(matches("/api/places/search")).toBe(false);
    expect(matches("/api/places/reverse")).toBe(false);
  });
});
