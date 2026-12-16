import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  logIn: vi.fn(),
  signUp: vi.fn(),
  startSession: vi.fn(),
  set: vi.fn(),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: h.set }) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr" }));
vi.mock("@/lib/device", () => ({ getDeviceId: async () => "dev1" }));
vi.mock("@/server/accounts", () => ({ logIn: h.logIn, signUp: h.signUp }));
vi.mock("@/server/current-user", () => ({ startSession: h.startSession }));
vi.mock("@/server/post-auth", () => ({
  postAuthRedirect: async (next: string) => {
    throw new Error(`REDIRECT ${next}`);
  },
}));

const { loginAction, signupAction } = await import("./actions");

const login = { email: "a@b.fr", password: "secret" };
const signup = { email: "alice@b.fr", password: "motdepasse1", ageConfirmed: true as const, termsAccepted: true as const };

beforeEach(() => {
  for (const f of Object.values(h)) f.mockReset();
});

describe("loginAction", () => {
  it("returns invalid and starts no session on bad credentials", async () => {
    h.logIn.mockResolvedValue({ ok: false, reason: "invalid" });
    expect(await loginAction(login, "/tokens")).toEqual({ error: "invalid" });
    expect(h.startSession).not.toHaveBeenCalled();
  });

  it("starts the session, sets the locale cookie and redirects on success", async () => {
    h.logIn.mockResolvedValue({ ok: true, userId: "u1", locale: "en" });
    await expect(loginAction(login, "/tokens")).rejects.toThrow("REDIRECT /tokens");
    expect(h.startSession).toHaveBeenCalledWith("u1");
    expect(h.set).toHaveBeenCalledWith("NEXT_LOCALE", "en", expect.any(Object));
  });

  it("treats a non-object input as invalid", async () => {
    expect(await loginAction(null as never, "/tokens")).toEqual({ error: "invalid" });
    expect(h.logIn).not.toHaveBeenCalled();
  });
});

describe("signupAction", () => {
  it("returns emailTaken", async () => {
    h.signUp.mockResolvedValue({ ok: false, reason: "emailTaken" });
    expect(await signupAction(signup, "/tokens")).toEqual({ error: "emailTaken" });
    expect(h.startSession).not.toHaveBeenCalled();
  });

  it("treats a non-object input as invalid", async () => {
    expect(await signupAction("x" as never, "/tokens")).toEqual({ error: "invalid" });
  });

  it("starts the session and redirects on success", async () => {
    h.signUp.mockResolvedValue({ ok: true, userId: "u2" });
    await expect(signupAction(signup, "/tokens")).rejects.toThrow("REDIRECT /tokens");
    expect(h.startSession).toHaveBeenCalledWith("u2");
    expect(h.signUp).toHaveBeenCalledWith(expect.objectContaining({ pseudonym: "alice", email: "alice@b.fr" }), expect.any(Object));
  });
});
