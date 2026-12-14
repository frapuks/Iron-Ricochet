import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const { sendNotification, deleteMany } = vi.hoisted(() => ({
  sendNotification: vi.fn(),
  deleteMany: vi.fn(async () => ({ count: 1 })),
}));
vi.mock("web-push", () => ({ default: { sendNotification } }));
vi.mock("@/lib/db", () => ({ db: { pushSubscription: { deleteMany } } }));

import { createPushTransport, readPushConfig, sendPushes, type PushDevice, type PushPayload } from "./push";

const vapid = { VAPID_PUBLIC_KEY: "pub", VAPID_PRIVATE_KEY: "priv", VAPID_SUBJECT: "mailto:a@b.test" };
const env = (e: Record<string, string>) => e as unknown as NodeJS.ProcessEnv;
const payload: PushPayload = { title: "Ricochet", body: "B", url: "/j/X", tag: "token-X" };
const device = (id: string, endpoint = `https://fcm.googleapis.com/fcm/send/${id}`): PushDevice => ({
  id,
  endpoint,
  p256dh: "p",
  auth: "a",
});

describe("push", () => {
  let tmp: string | undefined;
  afterEach(async () => {
    vi.restoreAllMocks();
    sendNotification.mockReset();
    deleteMany.mockClear();
    if (tmp) await rm(tmp, { recursive: true, force: true, maxRetries: 3 });
    tmp = undefined;
  });

  it("readPushConfig is null unless the three variables are set", () => {
    expect(readPushConfig(env(vapid))).toEqual({ publicKey: "pub", privateKey: "priv", subject: "mailto:a@b.test" });
    for (const key of Object.keys(vapid)) {
      expect(readPushConfig(env({ ...vapid, [key]: "" }))).toBeNull();
      const { [key]: _omit, ...rest } = vapid as Record<string, string>;
      void _omit;
      expect(readPushConfig(env(rest))).toBeNull();
    }
    expect(createPushTransport(env({}))).toBeNull();
  });

  it("writes the endpoint and payload to the outbox", async () => {
    tmp = await mkdtemp(path.join(os.tmpdir(), "push-outbox-"));
    const transport = createPushTransport(env({ ...vapid, PUSH_OUTBOX_DIR: tmp }))!;
    await expect(transport.send(device("d1"), payload)).resolves.toBe("sent");
    const files = await readdir(tmp);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/\.json$/);
    const body = JSON.parse(await readFile(path.join(tmp, files[0]), "utf8"));
    expect(body).toMatchObject({ endpoint: device("d1").endpoint, payload });
    expect(typeof body.createdAt).toBe("string");
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("sends through web-push with the VAPID details and TTL", async () => {
    sendNotification.mockResolvedValue({});
    const transport = createPushTransport(env(vapid))!;
    await expect(transport.send(device("d1"), payload)).resolves.toBe("sent");
    expect(sendNotification).toHaveBeenCalledWith(
      { endpoint: device("d1").endpoint, keys: { p256dh: "p", auth: "a" } },
      JSON.stringify(payload),
      {
        vapidDetails: { subject: "mailto:a@b.test", publicKey: "pub", privateKey: "priv" },
        TTL: 86_400,
        urgency: "normal",
        timeout: 10_000,
      },
    );
  });

  it("maps 404 and 410 to gone and rethrows other errors", async () => {
    const transport = createPushTransport(env(vapid))!;
    const err = (statusCode: number) => Object.assign(new Error("boom"), { statusCode });
    sendNotification.mockRejectedValueOnce(err(410));
    await expect(transport.send(device("d1"), payload)).resolves.toBe("gone");
    sendNotification.mockRejectedValueOnce(err(404));
    await expect(transport.send(device("d1"), payload)).resolves.toBe("gone");
    sendNotification.mockRejectedValueOnce(err(500));
    await expect(transport.send(device("d1"), payload)).rejects.toThrow("boom");
  });

  it.each([
    ["an unknown host saved by the outbox mode", "https://push.e2e.test/x"],
    ["a plain http endpoint", "http://fcm.googleapis.com/fcm/send/x"],
    ["an IP literal", "https://127.0.0.1/x"],
  ])("refuses %s before sending and reports it gone", async (_, endpoint) => {
    const transport = createPushTransport(env(vapid))!;
    await expect(transport.send(device("d1", endpoint), payload)).resolves.toBe("gone");
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("sendPushes prunes a refused endpoint through the real transport", async () => {
    const transport = createPushTransport(env(vapid))!;
    await sendPushes([{ device: device("stray", "https://push.e2e.test/x"), payload }], transport);
    expect(sendNotification).not.toHaveBeenCalled();
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: "stray" } });
  });

  it("sendPushes runs at most 4 sends at a time", async () => {
    let running = 0;
    let max = 0;
    const transport = {
      async send() {
        running++;
        max = Math.max(max, running);
        await new Promise((r) => setTimeout(r, 5));
        running--;
        return "sent" as const;
      },
    };
    const items = Array.from({ length: 10 }, (_, i) => ({ device: device(`d${i}`), payload }));
    await sendPushes(items, transport);
    expect(max).toBe(4);
  });

  it("sendPushes deletes a gone device", async () => {
    const transport = { send: vi.fn(async (d: PushDevice) => (d.id === "dead" ? ("gone" as const) : ("sent" as const))) };
    await sendPushes([device("ok"), device("dead")].map((d) => ({ device: d, payload })), transport);
    expect(deleteMany).toHaveBeenCalledTimes(1);
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: "dead" } });
  });

  it("sendPushes survives a failing device and logs only the host", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const transport = {
      send: vi.fn(async (d: PushDevice) => {
        if (d.id === "bad") throw new Error("boom");
        return "sent" as const;
      }),
    };
    const bad = device("bad", "https://push.example.test/secret/path-123");
    await expect(
      sendPushes([device("a"), bad, device("b")].map((d) => ({ device: d, payload })), transport),
    ).resolves.toBeUndefined();
    expect(transport.send).toHaveBeenCalledTimes(3);
    const logged = error.mock.calls.flat().join(" ");
    expect(logged).toContain("[push] send failed push.example.test");
    expect(logged).not.toContain("secret");
    expect(logged).not.toContain("path-123");
  });

  it("sendPushes logs a failed cleanup separately", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    deleteMany.mockRejectedValueOnce(new Error("db down"));
    const transport = { send: vi.fn(async () => "gone" as const) };
    await sendPushes([{ device: device("x", "https://push.example.test/p"), payload }], transport);
    const logged = error.mock.calls.flat().join(" ");
    expect(logged).toContain("[push] cleanup failed push.example.test");
    expect(logged).not.toContain("send failed");
  });

  it("sendPushes does nothing without a transport", async () => {
    await expect(sendPushes([{ device: device("a"), payload }], null)).resolves.toBeUndefined();
  });
});
