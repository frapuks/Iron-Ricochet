import { afterEach, describe, expect, it, vi } from "vitest";
import { currentPushSubscription, subscribeThisDevice, urlBase64ToUint8Array } from "./push-client";

describe("subscribeThisDevice", () => {
  afterEach(() => vi.unstubAllGlobals());

  function stub(permission: string) {
    const calls: string[] = [];
    const subscription = { toJSON: () => ({ endpoint: "https://e.test/x", keys: { p256dh: "p", auth: "a" } }) };
    vi.stubGlobal("Notification", { requestPermission: vi.fn(async () => (calls.push("permission"), permission)) });
    vi.stubGlobal("navigator", {
      serviceWorker: {
        register: vi.fn(async () => (calls.push("register"), {})),
        ready: Promise.resolve({ pushManager: { subscribe: vi.fn(async () => (calls.push("subscribe"), subscription)) } }),
        getRegistration: vi.fn(async () => { throw new Error("nope"); }),
      },
    });
    return calls;
  }

  it("asks for the permission before registering the worker", async () => {
    const calls = stub("granted");
    const result = await subscribeThisDevice("BAAA");
    expect(result).toEqual({ endpoint: "https://e.test/x", keys: { p256dh: "p", auth: "a" } });
    expect(calls).toEqual(["permission", "register", "subscribe"]);
  });

  it("registers nothing when the permission is not granted", async () => {
    const calls = stub("denied");
    await expect(subscribeThisDevice("BAAA")).resolves.toBe("denied");
    expect(calls).toEqual(["permission"]);
  });

  it("currentPushSubscription returns null when the lookup throws", async () => {
    stub("granted");
    await expect(currentPushSubscription()).resolves.toBeNull();
  });
});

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
