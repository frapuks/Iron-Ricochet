import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
const decideDirect = vi.fn();
const sendInBackground = vi.fn();

vi.mock("@/server/current-user", () => ({ getCurrentUser: () => getCurrentUser() }));
vi.mock("@/server/moderation", () => ({ decideDirect: (...a: unknown[]) => decideDirect(...a) }));
vi.mock("@/server/mail-queue", () => ({ sendInBackground: (m: unknown) => sendInBackground(m) }));

import { directDecisionAction } from "./actions";

const input = { action: "HIDE" as const, targetType: "STORY" as const, targetId: "s1" };

describe("directDecisionAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCurrentUser.mockResolvedValue({ id: "a1", role: "ADMIN" });
  });

  it("refuses a plain user and a visitor without deciding", async () => {
    getCurrentUser.mockResolvedValue({ id: "u1", role: "USER" });
    expect(await directDecisionAction(input)).toEqual({ error: "forbidden" });
    getCurrentUser.mockResolvedValue(null);
    expect(await directDecisionAction(input)).toEqual({ error: "forbidden" });
    expect(decideDirect).not.toHaveBeenCalled();
  });

  it("rejects malformed input", async () => {
    expect(await directDecisionAction({ ...input, action: "PURGE" as never })).toEqual({ error: "invalid" });
    expect(await directDecisionAction({ ...input, targetType: "PHOTO" as never })).toEqual({ error: "invalid" });
    expect(await directDecisionAction({ ...input, targetId: "" })).toEqual({ error: "invalid" });
    expect(await directDecisionAction(null as never)).toEqual({ error: "invalid" });
    expect(decideDirect).not.toHaveBeenCalled();
  });

  it("sends the mails when the decision is applied", async () => {
    const mail = { to: "x@y.z", subject: "s", text: "t", html: "h" };
    decideDirect.mockResolvedValue({ ok: true, mails: [mail] });
    expect(await directDecisionAction(input)).toEqual({ ok: true });
    expect(decideDirect).toHaveBeenCalledWith(input, "a1");
    expect(sendInBackground).toHaveBeenCalledWith([mail]);
  });

  it("maps a refusal and does not send mails", async () => {
    decideDirect.mockResolvedValue({ ok: false, reason: "notApplicable" });
    expect(await directDecisionAction(input)).toEqual({ error: "notApplicable" });
    decideDirect.mockResolvedValue({ ok: false, reason: "alreadyHandled" });
    expect(await directDecisionAction(input)).toEqual({ error: "notApplicable" });
    expect(sendInBackground).not.toHaveBeenCalled();
  });

  it("turns a thrown lock error into a generic error", async () => {
    decideDirect.mockRejectedValue(new Error("deadlock"));
    expect(await directDecisionAction(input)).toEqual({ error: "busy" });
    expect(sendInBackground).not.toHaveBeenCalled();
  });
});
