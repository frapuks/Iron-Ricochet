import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ getCurrentUser: vi.fn(), changePassword: vi.fn() }));
vi.mock("@/server/current-user", () => ({ getCurrentUser: h.getCurrentUser }));
vi.mock("@/server/profile", () => ({ changePassword: h.changePassword }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));

const { changePasswordAction } = await import("./actions");
const input = { currentPassword: "old password", newPassword: "brand new pass 1" };

beforeEach(() => {
  h.getCurrentUser.mockReset();
  h.changePassword.mockReset();
  h.getCurrentUser.mockResolvedValue({ id: "U", sessionId: "S" });
});

describe("changePasswordAction", () => {
  it("returns wrongPassword", async () => {
    h.changePassword.mockResolvedValue({ ok: false, reason: "wrongPassword" });
    expect(await changePasswordAction(input)).toEqual({ error: "wrongPassword" });
  });

  it("rejects a too short new password without touching the account", async () => {
    expect(await changePasswordAction({ ...input, newPassword: "short" })).toEqual({ error: "invalid" });
    expect(h.changePassword).not.toHaveBeenCalled();
  });

  it("redirects to Mon compte on success, keeping the current session", async () => {
    h.changePassword.mockResolvedValue({ ok: true });
    await expect(changePasswordAction(input)).rejects.toThrow(/^REDIRECT \/account\?saved=password$/);
    expect(h.changePassword).toHaveBeenCalledWith("U", "S", "old password", "brand new pass 1");
  });
});
