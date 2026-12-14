import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";

describe("next config headers", () => {
  it("sets the security headers on every route and keeps the service worker entry", async () => {
    const entries = await nextConfig.headers!();
    const all = entries.find((e) => e.source === "/:path*");
    expect(all).toBeDefined();
    const map = Object.fromEntries(all!.headers.map((h) => [h.key, h.value]));
    expect(map["X-Content-Type-Options"]).toBe("nosniff");
    expect(map["X-Frame-Options"]).toBe("DENY");
    expect(map["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(map["Permissions-Policy"]).toBe("camera=(self), geolocation=(self), microphone=()");
    expect(entries.some((e) => e.source === "/sw.js")).toBe(true);
  });
});
