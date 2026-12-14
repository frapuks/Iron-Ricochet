import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
const decideReport = vi.fn();
const listQueue = vi.fn();
const sendInBackground = vi.fn();

vi.mock("@/server/current-user", () => ({ getCurrentUser: () => getCurrentUser() }));
vi.mock("@/server/moderation", () => ({ decideReport: (...a: unknown[]) => decideReport(...a) }));
vi.mock("@/server/moderation-queue", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/moderation-queue")>()),
  listQueue: () => listQueue(),
}));
vi.mock("@/server/mail-queue", () => ({ sendInBackground: (m: unknown) => sendInBackground(m) }));

import { decideReportAction } from "./actions";

const admin = { id: "a1", role: "ADMIN" };

describe("decideReportAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCurrentUser.mockResolvedValue(admin);
    listQueue.mockResolvedValue([]);
  });

  it("refuses a plain user and a visitor without deciding", async () => {
    getCurrentUser.mockResolvedValue({ id: "u1", role: "USER" });
    expect(await decideReportAction("STORY.s1", "HIDE")).toEqual({ error: "forbidden" });
    getCurrentUser.mockResolvedValue(null);
    expect(await decideReportAction("STORY.s1", "HIDE")).toEqual({ error: "forbidden" });
    expect(decideReport).not.toHaveBeenCalled();
  });

  it("rejects an unknown action, a bad key and a comment over 500 characters", async () => {
    expect(await decideReportAction("STORY.s1", "BURN" as never)).toEqual({ error: "invalid" });
    expect(await decideReportAction(42 as never, "HIDE")).toEqual({ error: "invalid" });
    expect(await decideReportAction("STORY.s1", "DELETE", "x".repeat(501))).toEqual({ error: "invalid" });
    expect(await decideReportAction("STORY.s1", "DELETE", 3 as never)).toEqual({ error: "invalid" });
    expect(decideReport).not.toHaveBeenCalled();
  });

  it("sends the mails and returns the first remaining key", async () => {
    const mail = { to: "x@y.z", subject: "s", text: "t", html: "h" };
    decideReport.mockResolvedValue({ ok: true, mails: [mail] });
    listQueue.mockResolvedValue([{ key: "PASSAGE.p2" }, { key: "STORY.s3" }]);
    expect(await decideReportAction("STORY.s1", "HIDE", "x".repeat(500))).toEqual({ ok: true, next: "PASSAGE.p2" });
    expect(decideReport).toHaveBeenCalledWith("STORY.s1", "HIDE", "a1", "x".repeat(500));
    expect(sendInBackground).toHaveBeenCalledWith([mail]);
  });

  it("returns a null next when the queue is empty", async () => {
    decideReport.mockResolvedValue({ ok: true, mails: [] });
    expect(await decideReportAction("STORY.s1", "REJECT")).toEqual({ ok: true, next: null });
  });

  it("maps a refusal to its error", async () => {
    decideReport.mockResolvedValue({ ok: false, reason: "alreadyHandled" });
    expect(await decideReportAction("STORY.s1", "HIDE")).toEqual({ error: "alreadyHandled" });
    expect(sendInBackground).not.toHaveBeenCalled();
  });

  it("turns a thrown error (lock contention) into a busy error and sends nothing", async () => {
    decideReport.mockRejectedValue(new Error("deadlock detected"));
    expect(await decideReportAction("STORY.s1", "HIDE")).toEqual({ error: "busy" });
    expect(sendInBackground).not.toHaveBeenCalled();
  });
});
