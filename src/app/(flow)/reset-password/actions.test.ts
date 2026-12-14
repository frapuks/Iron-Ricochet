import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  resetPassword: vi.fn(),
  startSession: vi.fn(),
  set: vi.fn(),
  postAuthRedirect: vi.fn(async (next: string) => {
    throw new Error(`REDIRECT ${next}`);
  }),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: h.set }) }));
vi.mock("@/server/accounts", () => ({ resetPassword: h.resetPassword }));
vi.mock("@/server/current-user", () => ({ startSession: h.startSession }));
vi.mock("@/server/post-auth", () => ({ postAuthRedirect: h.postAuthRedirect }));

const { resetAction } = await import("./actions");

beforeEach(() => {
  h.resetPassword.mockReset();
  h.startSession.mockReset();
  h.set.mockReset();
  h.postAuthRedirect.mockClear();
});

describe("resetAction", () => {
  it("reads every failed reset as expired and starts no session", async () => {
    h.resetPassword.mockResolvedValue({ ok: false });
    expect(await resetAction("tok", "new password 2")).toEqual({ error: "expired" });
    expect(h.startSession).not.toHaveBeenCalled();
  });

  it("rejects a too short password without touching the account", async () => {
    expect(await resetAction("tok", "short")).toEqual({ error: "invalid" });
    expect(h.resetPassword).not.toHaveBeenCalled();
  });

  it("starts the session, sets the account's language and goes through the post-login steps", async () => {
    h.resetPassword.mockResolvedValue({ ok: true, userId: "u1", locale: "en" });
    await expect(resetAction("tok", "new password 2")).rejects.toThrow(/^REDIRECT \/tokens$/);
    expect(h.startSession).toHaveBeenCalledWith("u1");
    expect(h.set).toHaveBeenCalledWith("NEXT_LOCALE", "en", expect.objectContaining({ path: "/", sameSite: "lax" }));
    expect(h.postAuthRedirect).toHaveBeenCalledWith("/tokens");
  });
});
