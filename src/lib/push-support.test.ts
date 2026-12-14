import { describe, expect, it } from "vitest";
import { detectPushSupport, type PushEnv } from "./push-support";

const base: PushEnv = {
  userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537.36",
  platform: "Linux armv81",
  maxTouchPoints: 5,
  standalone: false,
  hasServiceWorker: true,
  hasPushManager: true,
  permission: "default",
};
const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1";

describe("detectPushSupport", () => {
  it("asks an iPhone Safari tab to install the site first", () => {
    expect(detectPushSupport({ ...base, userAgent: iphone, platform: "iPhone", hasPushManager: false })).toBe("iosNeedsInstall");
  });
  it("is ready on an installed iPhone", () => {
    expect(detectPushSupport({ ...base, userAgent: iphone, platform: "iPhone", standalone: true })).toBe("ready");
  });
  it("treats an iPad with a desktop user agent as iOS", () => {
    const ipad = { ...base, userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", platform: "MacIntel", maxTouchPoints: 5 };
    expect(detectPushSupport(ipad)).toBe("iosNeedsInstall");
    expect(detectPushSupport({ ...ipad, maxTouchPoints: 0 })).toBe("ready");
  });
  it("is unsupported without PushManager or service worker", () => {
    expect(detectPushSupport({ ...base, hasPushManager: false })).toBe("unsupported");
    expect(detectPushSupport({ ...base, hasServiceWorker: false })).toBe("unsupported");
  });
  it("is denied when the permission is denied", () => {
    expect(detectPushSupport({ ...base, permission: "denied" })).toBe("denied");
  });
});
