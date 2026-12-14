import { describe, expect, it } from "vitest";
import { isAllowedPushEndpoint, parsePushSubscription } from "./push-subscription-input";

const b64u = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
const p256dh = b64u(Uint8Array.from([0x04, ...new Array(64).fill(7)]));
const auth = b64u(new Uint8Array(16).fill(9));
const sub = (endpoint: string, keys = { p256dh, auth }) => ({ endpoint, keys });

describe("isAllowedPushEndpoint", () => {
  it.each([
    "https://fcm.googleapis.com/fcm/send/x",
    "https://updates.push.services.mozilla.com/wpush/v2/x",
    "https://web.push.apple.com/x",
    "https://par02p.notify.windows.com/w/?token=x",
  ])("accepts %s", (e) => expect(isAllowedPushEndpoint(e, false)).toBe(true));

  it.each([
    "http://fcm.googleapis.com/x",
    "https://evil.test/x",
    "https://fcm.googleapis.com.evil.test/x",
    "https://evilpush.apple.com/x",
    "https://push.apple.com/x",
    "https://127.0.0.1/x",
    "https://[::1]/x",
    "https://user:pw@fcm.googleapis.com/x",
    "not a url",
    `https://fcm.googleapis.com/${"a".repeat(2048)}`,
  ])("refuses %s", (e) => expect(isAllowedPushEndpoint(e, false)).toBe(false));

  it("accepts any https host with anyHost, but never http", () => {
    expect(isAllowedPushEndpoint("https://push.e2e.test/x", true)).toBe(true);
    expect(isAllowedPushEndpoint("http://push.e2e.test/x", true)).toBe(false);
  });
});

describe("parsePushSubscription", () => {
  const ok = "https://fcm.googleapis.com/fcm/send/x";

  it("accepts a 65-byte p256dh starting with 0x04 and a 16-byte auth", () => {
    expect(parsePushSubscription(sub(ok), false)).toEqual(sub(ok));
  });

  it("refuses a 64-byte p256dh", () => {
    const short = b64u(Uint8Array.from([0x04, ...new Array(63).fill(7)]));
    expect(parsePushSubscription(sub(ok, { p256dh: short, auth }), false)).toBeNull();
  });

  it("refuses a p256dh starting with 0x05", () => {
    const bad = b64u(Uint8Array.from([0x05, ...new Array(64).fill(7)]));
    expect(parsePushSubscription(sub(ok, { p256dh: bad, auth }), false)).toBeNull();
  });

  it("refuses a wrong auth length", () => {
    expect(parsePushSubscription(sub(ok, { p256dh, auth: b64u(new Uint8Array(15)) }), false)).toBeNull();
  });

  it("refuses a disallowed endpoint and non-objects", () => {
    expect(parsePushSubscription(sub("https://evil.test/x"), false)).toBeNull();
    expect(parsePushSubscription(null, false)).toBeNull();
    expect(parsePushSubscription("x", false)).toBeNull();
    expect(parsePushSubscription({ endpoint: 1, keys: {} }, false)).toBeNull();
  });

  it("honours anyHost", () => {
    expect(parsePushSubscription(sub("https://push.e2e.test/x"), true)).not.toBeNull();
    expect(parsePushSubscription(sub("https://push.e2e.test/x"), false)).toBeNull();
  });
});
