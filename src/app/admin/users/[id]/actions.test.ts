import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
const deleteUserByAdmin = vi.fn();
const redirect = vi.fn((to: string) => {
  throw new Error(`NEXT_REDIRECT:${to}`);
});

vi.mock("@/server/current-user", () => ({ getCurrentUser: () => getCurrentUser() }));
vi.mock("@/server/moderation", () => ({ deleteUserByAdmin: (...a: unknown[]) => deleteUserByAdmin(...a) }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));

import { deleteUserAction } from "./actions";

describe("deleteUserAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCurrentUser.mockResolvedValue({ id: "a1", role: "ADMIN" });
  });

  it("refuses a plain user without deleting", async () => {
    getCurrentUser.mockResolvedValue({ id: "u1", role: "USER" });
    expect(await deleteUserAction("u2")).toEqual({ error: "forbidden" });
    expect(deleteUserByAdmin).not.toHaveBeenCalled();
  });

  it("validates the arguments before deleting", async () => {
    expect(await deleteUserAction("")).toEqual({ error: "invalid" });
    expect(await deleteUserAction("u2", "x".repeat(501))).toEqual({ error: "invalid" });
    expect(await deleteUserAction("u2", 3 as never)).toEqual({ error: "invalid" });
    expect(deleteUserByAdmin).not.toHaveBeenCalled();
  });

  it("maps an admin account and an unknown account", async () => {
    deleteUserByAdmin.mockResolvedValue({ ok: false, reason: "admin" });
    expect(await deleteUserAction("u2")).toEqual({ error: "admin" });
    deleteUserByAdmin.mockResolvedValue({ ok: false, reason: "notFound" });
    expect(await deleteUserAction("u2")).toEqual({ error: "notFound" });
  });

  it("turns a thrown lock error into a generic error", async () => {
    deleteUserByAdmin.mockRejectedValue(new Error("timeout"));
    expect(await deleteUserAction("u2")).toEqual({ error: "busy" });
  });

  it("redirects to the list once deleted", async () => {
    deleteUserByAdmin.mockResolvedValue({ ok: true });
    await expect(deleteUserAction("u2", "note")).rejects.toThrow("NEXT_REDIRECT:/admin/users");
    expect(deleteUserByAdmin).toHaveBeenCalledWith("u2", "a1", "note");
  });
});
