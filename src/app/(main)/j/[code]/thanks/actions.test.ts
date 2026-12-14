import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  signUp: vi.fn(),
  attachHolder: vi.fn(),
  findBrowserCurrentHolder: vi.fn(),
  getCurrentUser: vi.fn(),
  startSession: vi.fn(),
  postAuthRedirect: vi.fn((next: string) => {
    throw new Error(`REDIRECT ${next}`);
  }),
}));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr" }));
vi.mock("@/lib/device", () => ({ getDeviceId: async () => "dev" }));
vi.mock("@/server/accounts", () => ({
  signUp: h.signUp,
  attachHolder: h.attachHolder,
  findBrowserCurrentHolder: h.findBrowserCurrentHolder,
}));
vi.mock("@/server/current-user", () => ({ getCurrentUser: h.getCurrentUser, startSession: h.startSession }));
vi.mock("@/server/holder-session", () => ({ getBrowserKeyHash: async () => "k".repeat(64) }));
vi.mock("@/server/post-auth", () => ({ postAuthRedirect: h.postAuthRedirect }));
vi.mock("@/server/token-view", () => ({ findTokenId: async () => "tok1" }));

const { thanksSignupAction } = await import("./actions");

const input = { email: "a@b.fr", password: "correct horse", termsAccepted: true as const };

beforeEach(() => {
  Object.values(h).forEach((f) => f.mockClear());
  h.getCurrentUser.mockResolvedValue(null);
  h.findBrowserCurrentHolder.mockResolvedValue({ id: "h1", pseudonym: "Alice", pseudonymMasked: false });
  h.signUp.mockResolvedValue({ ok: true, userId: "u1" });
});

describe("thanksSignupAction", () => {
  it("refuses with notHolder when someone is logged in", async () => {
    h.getCurrentUser.mockResolvedValue({ id: "u0" });
    expect(await thanksSignupAction("4F7K-2QXM-H8TB", input)).toEqual({ error: "notHolder" });
    expect(h.signUp).not.toHaveBeenCalled();
  });

  it("refuses with notHolder when the browser does not hold the token", async () => {
    h.findBrowserCurrentHolder.mockResolvedValue(null);
    expect(await thanksSignupAction("4F7K-2QXM-H8TB", input)).toEqual({ error: "notHolder" });
    expect(h.signUp).not.toHaveBeenCalled();
  });

  it("signs up with the holder's pseudonym, attaches it and redirects", async () => {
    await expect(thanksSignupAction("4F7K-2QXM-H8TB", input)).rejects.toThrow(/^REDIRECT \/tokens$/);
    expect(h.signUp.mock.calls[0][0]).toMatchObject({ pseudonym: "Alice", ageConfirmed: true, termsAccepted: true });
    expect(h.startSession).toHaveBeenCalledWith("u1");
    expect(h.attachHolder).toHaveBeenCalledWith("u1", "h1", "k".repeat(64));
  });

  it("carries a masked holder's mask over to the new account", async () => {
    h.findBrowserCurrentHolder.mockResolvedValue({ id: "h1", pseudonym: "Bad", pseudonymMasked: true });
    await expect(thanksSignupAction("4F7K-2QXM-H8TB", input)).rejects.toThrow(/^REDIRECT/);
    expect(h.signUp.mock.calls[0][1]).toMatchObject({ pseudonymMasked: true });
  });

  it("returns the signup error", async () => {
    h.signUp.mockResolvedValue({ ok: false, reason: "emailTaken" });
    expect(await thanksSignupAction("4F7K-2QXM-H8TB", input)).toEqual({ error: "emailTaken" });
    expect(h.attachHolder).not.toHaveBeenCalled();
  });
});
