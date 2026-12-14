import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  markTokenSeen: vi.fn(),
  findToken: vi.fn(),
  countPassages: vi.fn(),
  setTokenAlert: vi.fn(),
  getPushPublicKey: vi.fn(),
  savePushDevice: vi.fn(),
  removePushDevice: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: h.revalidatePath }));
vi.mock("@/server/alerts", () => ({ setTokenAlert: h.setTokenAlert }));
vi.mock("@/server/push", () => ({ getPushPublicKey: h.getPushPublicKey }));
vi.mock("@/server/push-devices", () => ({ savePushDevice: h.savePushDevice, removePushDevice: h.removePushDevice }));
vi.mock("@/server/current-user", () => ({ getCurrentUser: h.getCurrentUser }));
vi.mock("@/server/my-tokens", () => ({ markTokenSeen: h.markTokenSeen }));
vi.mock("@/lib/db", () => ({
  db: { token: { findUnique: h.findToken }, passage: { count: h.countPassages } },
}));

const { markTokenSeenAction, setTokenAlertAction, savePushDeviceAction, removePushDeviceAction } = await import("./actions");

const b64u = (bytes: number[]) => Buffer.from(bytes).toString("base64url");
const validSub = {
  endpoint: "https://fcm.googleapis.com/fcm/send/x",
  keys: { p256dh: b64u([4, ...new Array(64).fill(1)]), auth: b64u(new Array(16).fill(2)) },
};

beforeEach(() => {
  for (const f of Object.values(h)) f.mockReset();
  h.getCurrentUser.mockResolvedValue({ id: "U" });
  h.findToken.mockResolvedValue({ id: "T" });
  h.countPassages.mockResolvedValue(1);
  h.getPushPublicKey.mockReturnValue("KEY");
  delete process.env.PUSH_OUTBOX_DIR;
});

describe("markTokenSeenAction", () => {
  it("marks the token seen for a user who received a passage of it", async () => {
    await markTokenSeenAction("4F7K-2QXM-H8TB");
    expect(h.markTokenSeen).toHaveBeenCalledWith("U", "T");
  });

  it("does nothing when logged out", async () => {
    h.getCurrentUser.mockResolvedValue(null);
    await markTokenSeenAction("4F7K-2QXM-H8TB");
    expect(h.markTokenSeen).not.toHaveBeenCalled();
  });

  it("does nothing for a stranger to the token", async () => {
    h.countPassages.mockResolvedValue(0);
    await markTokenSeenAction("4F7K-2QXM-H8TB");
    expect(h.markTokenSeen).not.toHaveBeenCalled();
  });

  it("does nothing for an unknown code", async () => {
    h.findToken.mockResolvedValue(null);
    await markTokenSeenAction("4F7K-2QXM-H8TB");
    expect(h.markTokenSeen).not.toHaveBeenCalled();
  });

  it("does nothing for a non-string code", async () => {
    await markTokenSeenAction(123 as unknown as string);
    expect(h.markTokenSeen).not.toHaveBeenCalled();
    expect(h.findToken).not.toHaveBeenCalled();
  });
});

describe("setTokenAlertAction", () => {
  const code = "4F7K-2QXM-H8TB";

  it("returns login when logged out", async () => {
    h.getCurrentUser.mockResolvedValue(null);
    expect(await setTokenAlertAction(code, "push", true)).toEqual({ error: "login" });
    expect(h.setTokenAlert).not.toHaveBeenCalled();
  });

  it("refuses an unknown channel or malformed input", async () => {
    expect(await setTokenAlertAction(code, "sms", true)).toEqual({ error: "invalid" });
    expect(await setTokenAlertAction(code, "push", "yes")).toEqual({ error: "invalid" });
    expect(await setTokenAlertAction(42, "push", true)).toEqual({ error: "invalid" });
    expect(h.setTokenAlert).not.toHaveBeenCalled();
  });

  it("returns pushOff when turning push on without a configured key", async () => {
    h.getPushPublicKey.mockReturnValue(null);
    expect(await setTokenAlertAction(code, "push", true)).toEqual({ error: "pushOff" });
    expect(h.setTokenAlert).not.toHaveBeenCalled();
  });

  it("still turns push off without a configured key", async () => {
    h.getPushPublicKey.mockReturnValue(null);
    h.setTokenAlert.mockResolvedValue({ ok: true, alerts: { push: false, email: false } });
    expect(await setTokenAlertAction(code, "push", false)).toEqual({ ok: true, alerts: { push: false, email: false } });
  });

  it("saves for the current user and revalidates", async () => {
    h.setTokenAlert.mockResolvedValue({ ok: true, alerts: { push: true, email: false } });
    expect(await setTokenAlertAction(code, "push", true)).toEqual({ ok: true, alerts: { push: true, email: false } });
    expect(h.setTokenAlert).toHaveBeenCalledWith("U", code, "push", true);
    expect(h.revalidatePath).toHaveBeenCalledWith("/tokens");
  });

  it("maps a refusal to its error", async () => {
    h.setTokenAlert.mockResolvedValue({ ok: false, reason: "unverified" });
    expect(await setTokenAlertAction(code, "email", true)).toEqual({ error: "unverified" });
  });
});

describe("savePushDeviceAction", () => {
  it("returns login when logged out", async () => {
    h.getCurrentUser.mockResolvedValue(null);
    expect(await savePushDeviceAction(validSub)).toEqual({ error: "login" });
  });

  it("returns pushOff when push is not configured", async () => {
    h.getPushPublicKey.mockReturnValue(null);
    expect(await savePushDeviceAction(validSub)).toEqual({ error: "pushOff" });
    expect(h.savePushDevice).not.toHaveBeenCalled();
  });

  it("refuses a disallowed endpoint", async () => {
    expect(await savePushDeviceAction({ ...validSub, endpoint: "https://evil.test/x" })).toEqual({ error: "invalid" });
    expect(h.savePushDevice).not.toHaveBeenCalled();
  });

  it("allows any host only when PUSH_OUTBOX_DIR is set", async () => {
    const sub = { ...validSub, endpoint: "https://push.e2e.test/x" };
    expect(await savePushDeviceAction(sub)).toEqual({ error: "invalid" });
    process.env.PUSH_OUTBOX_DIR = "/tmp/outbox";
    expect(await savePushDeviceAction(sub)).toEqual({ ok: true });
    expect(h.savePushDevice).toHaveBeenCalledWith("U", sub);
  });

  it("saves a valid subscription for the current user", async () => {
    expect(await savePushDeviceAction(validSub)).toEqual({ ok: true });
    expect(h.savePushDevice).toHaveBeenCalledWith("U", validSub);
  });
});

describe("removePushDeviceAction", () => {
  it("returns login when logged out", async () => {
    h.getCurrentUser.mockResolvedValue(null);
    expect(await removePushDeviceAction("https://fcm.googleapis.com/x")).toEqual({ error: "login" });
  });

  it("refuses a non-string or oversized endpoint", async () => {
    expect(await removePushDeviceAction(5)).toEqual({ error: "invalid" });
    expect(await removePushDeviceAction("x".repeat(2049))).toEqual({ error: "invalid" });
  });

  it("removes the device of the current user", async () => {
    expect(await removePushDeviceAction("https://fcm.googleapis.com/x")).toEqual({ ok: true });
    expect(h.removePushDevice).toHaveBeenCalledWith("U", "https://fcm.googleapis.com/x");
  });
});
