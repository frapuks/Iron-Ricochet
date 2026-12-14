import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  endSession: vi.fn(),
  deleteAccountWithPassword: vi.fn(),
  updatePseudonym: vi.fn(),
}));
vi.mock("@/server/current-user", () => ({ getCurrentUser: h.getCurrentUser, endSession: h.endSession }));
vi.mock("@/server/account-deletion", () => ({ deleteAccountWithPassword: h.deleteAccountWithPassword }));
vi.mock("@/server/accounts", () => ({ sendVerificationEmail: vi.fn() }));
vi.mock("@/server/profile", () => ({ updatePseudonym: h.updatePseudonym }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));

const { deleteAccountAction, updatePseudonymAction } = await import("./actions");
const input = { mode: "erase" as const, currentPassword: "secret pass" };

beforeEach(() => {
  for (const f of Object.values(h)) f.mockReset();
  h.getCurrentUser.mockResolvedValue({ id: "U" });
});

describe("updatePseudonymAction", () => {
  it("saves a new pseudonym", async () => {
    h.updatePseudonym.mockResolvedValue({ ok: true });
    expect(await updatePseudonymAction(" Camille ")).toEqual({ ok: true });
    expect(h.updatePseudonym).toHaveBeenCalledWith("U", "Camille");
  });

  it("refuses the masked pseudonym again", async () => {
    h.updatePseudonym.mockResolvedValue({ ok: false, reason: "samePseudonym" });
    expect(await updatePseudonymAction("Vilain")).toEqual({ error: "samePseudonym" });
  });
});

describe("deleteAccountAction", () => {
  it("rejects an unknown mode without touching the account", async () => {
    expect(await deleteAccountAction({ mode: "nope" as never, currentPassword: "x" })).toEqual({ error: "invalid" });
    expect(h.deleteAccountWithPassword).not.toHaveBeenCalled();
  });

  it("returns wrongPassword and keeps the session", async () => {
    h.deleteAccountWithPassword.mockResolvedValue({ ok: false, reason: "wrongPassword" });
    expect(await deleteAccountAction(input)).toEqual({ error: "wrongPassword" });
    expect(h.endSession).not.toHaveBeenCalled();
  });

  it("returns admin", async () => {
    h.deleteAccountWithPassword.mockResolvedValue({ ok: false, reason: "admin" });
    expect(await deleteAccountAction(input)).toEqual({ error: "admin" });
  });

  it("ends the session and redirects home on success", async () => {
    h.deleteAccountWithPassword.mockResolvedValue({ ok: true });
    await expect(deleteAccountAction({ mode: "keepAnonymous", currentPassword: "secret pass" })).rejects.toThrow(/^REDIRECT \/$/);
    expect(h.deleteAccountWithPassword).toHaveBeenCalledWith("U", "secret pass", "keepAnonymous");
    expect(h.endSession).toHaveBeenCalledOnce();
  });
});
