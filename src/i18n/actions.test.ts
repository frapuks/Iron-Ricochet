import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ set: vi.fn(), getCurrentUser: vi.fn(), setUserLocale: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: h.set }) }));
vi.mock("@/server/current-user", () => ({ getCurrentUser: h.getCurrentUser }));
vi.mock("@/server/profile", () => ({ setUserLocale: h.setUserLocale }));

const { setLocale } = await import("./actions");

beforeEach(() => {
  for (const f of Object.values(h)) f.mockReset();
});

describe("setLocale", () => {
  it("sets the cookie and saves the choice on the account when logged in", async () => {
    h.getCurrentUser.mockResolvedValue({ id: "U" });
    await setLocale("en");
    expect(h.set).toHaveBeenCalledWith("NEXT_LOCALE", "en", expect.any(Object));
    expect(h.setUserLocale).toHaveBeenCalledWith("U", "en");
  });

  it("only sets the cookie when logged out", async () => {
    h.getCurrentUser.mockResolvedValue(null);
    await setLocale("fr");
    expect(h.set).toHaveBeenCalled();
    expect(h.setUserLocale).not.toHaveBeenCalled();
  });

  it("ignores an unknown locale", async () => {
    await setLocale("de" as never);
    expect(h.set).not.toHaveBeenCalled();
    expect(h.setUserLocale).not.toHaveBeenCalled();
  });
});
