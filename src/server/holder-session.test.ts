import { beforeEach, describe, expect, it, vi } from "vitest";
import { generateBrowserKey, hashBrowserKey, HOLDER_COOKIE } from "@/lib/holder-key";

const h = vi.hoisted(() => ({
  jar: new Map<string, string>(),
  listAttachableHolders: vi.fn(),
  updateMany: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (h.jar.has(name) ? { name, value: h.jar.get(name) } : undefined),
    set: (name: string, value: string) => void h.jar.set(name, value),
    delete: (name: string) => void h.jar.delete(name),
  }),
}));
vi.mock("./accounts", () => ({ listAttachableHolders: h.listAttachableHolders }));
vi.mock("@/lib/db", () => ({ db: { holder: { updateMany: h.updateMany } } }));

const { forgetBrowserKeyAtLogout } = await import("./holder-session");

beforeEach(() => {
  h.jar.clear();
  h.listAttachableHolders.mockReset();
  h.updateMany.mockReset();
});

describe("forgetBrowserKeyAtLogout", () => {
  it("deletes the cookie when every passage of this browser belongs to an account", async () => {
    const key = generateBrowserKey();
    h.jar.set(HOLDER_COOKIE, key);
    h.listAttachableHolders.mockResolvedValue([]);
    expect(await forgetBrowserKeyAtLogout("U")).toBe("forgotten");
    expect(h.listAttachableHolders).toHaveBeenCalledWith(await hashBrowserKey(key));
    expect(h.jar.has(HOLDER_COOKIE)).toBe(false);
  });

  it("keeps the cookie while it is the only link to passages no account has taken", async () => {
    const key = generateBrowserKey();
    h.jar.set(HOLDER_COOKIE, key);
    h.listAttachableHolders.mockResolvedValue([{ holderId: "H" }]);
    expect(await forgetBrowserKeyAtLogout("U")).toBe("kept");
    expect(h.jar.has(HOLDER_COOKIE)).toBe(true);
    // The account's own holders still stop answering to this browser.
    expect(h.updateMany).toHaveBeenCalledWith({
      where: { userId: "U", browserToken: await hashBrowserKey(key) },
      data: { browserToken: null },
    });
  });

  it("unlinks nothing when nobody was logged in", async () => {
    h.jar.set(HOLDER_COOKIE, generateBrowserKey());
    h.listAttachableHolders.mockResolvedValue([{ holderId: "H" }]);
    expect(await forgetBrowserKeyAtLogout(null)).toBe("kept");
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("deletes a missing or malformed cookie without looking anything up", async () => {
    h.jar.set(HOLDER_COOKIE, "not-a-key");
    expect(await forgetBrowserKeyAtLogout("U")).toBe("forgotten");
    expect(h.jar.has(HOLDER_COOKIE)).toBe(false);
    expect(await forgetBrowserKeyAtLogout("U")).toBe("forgotten");
    expect(h.listAttachableHolders).not.toHaveBeenCalled();
    expect(h.updateMany).not.toHaveBeenCalled();
  });
});
