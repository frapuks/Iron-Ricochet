import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// No database: each delivery step is mocked, to prove one failing step never stops the others.
const h = vi.hoisted(() => ({
  after: vi.fn((cb: () => Promise<void>) => void cb()),
  createNotifications: vi.fn(),
  sendPushes: vi.fn(),
  sendMail: vi.fn(),
}));
vi.mock("next/server", () => ({ after: h.after }));
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("./notifications", () => ({ createNotifications: h.createNotifications }));
vi.mock("./push", () => ({ sendPushes: h.sendPushes, getPushPublicKey: () => null }));
vi.mock("./mailer", () => ({ sendMail: h.sendMail, describeMailError: () => "boom" }));

import { deliverPlan, notifyInBackground, type FanoutPlan } from "./notification-fanout";

const plan: FanoutPlan = {
  notifications: [{ userId: "u1", type: "NEW_PASSAGE", targetType: "passage", targetId: "p1" }],
  pushes: [
    {
      device: { id: "d1", endpoint: "https://fcm.googleapis.com/fcm/send/x", p256dh: "p", auth: "a" },
      payload: { title: "Ricochet", body: "b", url: "/j/C", tag: "token-C" },
    },
  ],
  mails: [
    { to: "a@x.fr", subject: "s1", text: "t", html: "h" },
    { to: "b@x.fr", subject: "s2", text: "t", html: "h" },
  ],
};

describe("deliverPlan", () => {
  let log: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    h.createNotifications.mockResolvedValue(undefined);
    h.sendPushes.mockResolvedValue(undefined);
    h.sendMail.mockResolvedValue(undefined);
    log = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    log.mockRestore();
    vi.clearAllMocks();
  });

  it("still sends the pushes and the mails when the centre rows fail", async () => {
    h.createNotifications.mockRejectedValue(new Error("db down"));
    await expect(deliverPlan(plan)).resolves.toBeUndefined();
    expect(h.sendPushes).toHaveBeenCalledWith(plan.pushes);
    expect(h.sendMail).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^\[notify\]/), expect.anything());
  });

  it("still sends the mails when push fails, and the next mail when one fails", async () => {
    h.sendPushes.mockRejectedValue(new Error("push"));
    h.sendMail.mockRejectedValueOnce(new Error("smtp"));
    await expect(deliverPlan(plan)).resolves.toBeUndefined();
    expect(h.createNotifications).toHaveBeenCalledWith(expect.anything(), plan.notifications);
    expect(h.sendMail).toHaveBeenCalledTimes(2);
    expect(h.sendMail.mock.calls[1][0].to).toBe("b@x.fr");
    expect(log).toHaveBeenCalledTimes(2);
  });

  it("delivers in the background after the response", async () => {
    notifyInBackground(async () => plan);
    expect(h.after).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(h.sendMail).toHaveBeenCalledTimes(2));
  });

  it("logs a failing plan instead of throwing", async () => {
    notifyInBackground(async () => {
      throw new Error("plan");
    });
    await vi.waitFor(() => expect(log).toHaveBeenCalledTimes(1));
    expect(h.createNotifications).not.toHaveBeenCalled();
  });

  it("falls back to a detached promise outside a request scope", async () => {
    h.after.mockImplementationOnce(() => {
      throw new Error("outside a request scope");
    });
    notifyInBackground(async () => plan);
    await vi.waitFor(() => expect(h.sendMail).toHaveBeenCalledTimes(2));
  });
});
