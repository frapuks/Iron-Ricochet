import { beforeEach, describe, expect, it, vi } from "vitest";

const fileReport = vi.fn();
const sendInBackground = vi.fn();
vi.mock("@/server/reports", () => ({ fileReport: (...a: unknown[]) => fileReport(...a) }));
vi.mock("@/server/mail-queue", () => ({ sendInBackground: (...a: unknown[]) => sendInBackground(...a) }));
vi.mock("@/server/viewer-identity", () => ({
  getViewerIdentity: async () => ({ keyHash: "k", user: { id: "u1", pseudonym: "Alice", pseudonymMasked: false } }),
}));
vi.mock("@/server/current-user", () => ({ getCurrentUser: async () => ({ id: "u1", email: "alice@mail.fr" }) }));
vi.mock("@/lib/device", () => ({ getDeviceId: async () => "device-unit-test" }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "en" }));

import { reportAction } from "./report-actions";

const input = { storyId: "s1", reason: "OTHER" as const, explanation: "Une explication assez longue." };

describe("reportAction", () => {
  beforeEach(() => vi.clearAllMocks());

  it("refuses a non-object input", async () => {
    expect(await reportAction("x" as never)).toEqual({ error: "invalid" });
    expect(fileReport).not.toHaveBeenCalled();
  });

  it("refuses a too short explanation", async () => {
    expect(await reportAction({ ...input, explanation: "court" })).toEqual({ error: "invalid" });
    expect(fileReport).not.toHaveBeenCalled();
  });

  it("passes the account email, device id and locale to fileReport", async () => {
    fileReport.mockResolvedValue({ ok: true, hidden: false, mails: [] });
    await reportAction(input);
    expect(fileReport).toHaveBeenCalledWith(
      expect.objectContaining(input),
      expect.objectContaining({ userEmail: "alice@mail.fr", deviceId: "device-unit-test", locale: "en" }),
    );
  });

  it("sends the mails and returns hidden on success", async () => {
    const m = { to: "a@b.c", subject: "s", text: "t", html: "h" };
    fileReport.mockResolvedValue({ ok: true, hidden: true, mails: [m] });
    expect(await reportAction(input)).toEqual({ ok: true, hidden: true });
    expect(sendInBackground).toHaveBeenCalledWith([m]);
  });

  it("maps a refusal to its error code", async () => {
    fileReport.mockResolvedValue({ ok: false, reason: "already" });
    expect(await reportAction(input)).toEqual({ error: "already" });
    expect(sendInBackground).not.toHaveBeenCalled();
  });

  it("turns a lock wait into a busy error", async () => {
    fileReport.mockRejectedValue(Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" }));
    expect(await reportAction(input)).toEqual({ error: "busy" });
    expect(sendInBackground).not.toHaveBeenCalled();
  });

  it("turns any other failure into the generic error instead of throwing", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    fileReport.mockRejectedValue(new Error("connection lost"));
    expect(await reportAction(input)).toEqual({ error: "failed" });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
