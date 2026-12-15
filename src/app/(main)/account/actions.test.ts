import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  endSession: vi.fn(),
  deleteAccountWithPassword: vi.fn(),
  updatePseudonym: vi.fn(),
  removePushDevice: vi.fn(),
  forgetBrowserKeyAtLogout: vi.fn(),
}));
vi.mock("@/server/push-devices", () => ({ removePushDevice: h.removePushDevice }));
vi.mock("@/server/current-user", () => ({ getCurrentUser: h.getCurrentUser, endSession: h.endSession }));
vi.mock("@/server/account-deletion", () => ({ deleteAccountWithPassword: h.deleteAccountWithPassword }));
vi.mock("@/server/accounts", () => ({ sendVerificationEmail: vi.fn() }));
vi.mock("@/server/profile", () => ({ updatePseudonym: h.updatePseudonym }));
vi.mock("@/server/holder-session", () => ({ forgetBrowserKeyAtLogout: h.forgetBrowserKeyAtLogout }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));

import { Prisma } from "@/generated/prisma/client";

const { deleteAccountAction, logoutAction, updatePseudonymAction } = await import("./actions");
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

  it("returns busy and keeps the session when the account is busy, so the user can retry", async () => {
    h.deleteAccountWithPassword.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("x", { code: "P2028", clientVersion: "test" }));
    expect(await deleteAccountAction(input)).toEqual({ error: "busy" });
    expect(h.endSession).not.toHaveBeenCalled();
  });

  it("still throws errors that are not busy errors", async () => {
    h.deleteAccountWithPassword.mockRejectedValue(new Error("boom"));
    await expect(deleteAccountAction(input)).rejects.toThrow("boom");
  });

  it("ends the session and redirects home on success", async () => {
    h.deleteAccountWithPassword.mockResolvedValue({ ok: true });
    await expect(deleteAccountAction({ mode: "keepAnonymous", currentPassword: "secret pass" })).rejects.toThrow(/^REDIRECT \/$/);
    expect(h.deleteAccountWithPassword).toHaveBeenCalledWith("U", "secret pass", "keepAnonymous");
    expect(h.endSession).toHaveBeenCalledOnce();
  });
});

describe("logoutAction", () => {
  it("removes this browser's device, then ends the session", async () => {
    const order: string[] = [];
    h.removePushDevice.mockImplementation(async () => void order.push("remove"));
    h.endSession.mockImplementation(async () => void order.push("end"));
    await expect(logoutAction("https://fcm.googleapis.com/x")).rejects.toThrow(/^REDIRECT \/$/);
    expect(h.removePushDevice).toHaveBeenCalledWith("U", "https://fcm.googleapis.com/x");
    expect(order).toEqual(["remove", "end"]);
  });

  it("only ends the session without an endpoint, or when logged out", async () => {
    await expect(logoutAction()).rejects.toThrow(/^REDIRECT \/$/);
    await expect(logoutAction(42)).rejects.toThrow(/^REDIRECT \/$/);
    h.getCurrentUser.mockResolvedValue(null);
    await expect(logoutAction("https://fcm.googleapis.com/x")).rejects.toThrow(/^REDIRECT \/$/);
    expect(h.removePushDevice).not.toHaveBeenCalled();
    expect(h.endSession).toHaveBeenCalledTimes(3);
  });

  it("still logs out, and logs why, when the device removal fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    h.removePushDevice.mockRejectedValue(new Error("db down"));
    await expect(logoutAction("https://fcm.googleapis.com/x")).rejects.toThrow(/^REDIRECT \/$/);
    expect(h.endSession).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalledWith("[logout] push device not removed:", "db down");
    error.mockRestore();
  });

  it("still logs out when reading the current user fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    h.getCurrentUser.mockRejectedValue(new Error("db down"));
    await expect(logoutAction("https://fcm.googleapis.com/x")).rejects.toThrow(/^REDIRECT \/$/);
    expect(h.endSession).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });

  it("forgets this browser as a holder after ending the session, with or without JavaScript", async () => {
    const order: string[] = [];
    h.endSession.mockImplementation(async () => void order.push("end"));
    h.forgetBrowserKeyAtLogout.mockImplementation(async () => void order.push("forget"));
    await expect(logoutAction("https://fcm.googleapis.com/x")).rejects.toThrow(/^REDIRECT \/$/);
    await expect(logoutAction(new FormData())).rejects.toThrow(/^REDIRECT \/$/);
    expect(order).toEqual(["end", "forget", "end", "forget"]);
    expect(h.forgetBrowserKeyAtLogout).toHaveBeenCalledWith("U");
  });

  it("forgets the browser without an account when nobody is logged in", async () => {
    h.getCurrentUser.mockResolvedValue(null);
    await expect(logoutAction()).rejects.toThrow(/^REDIRECT \/$/);
    expect(h.forgetBrowserKeyAtLogout).toHaveBeenCalledWith(null);
  });

  it("still logs out, and logs why, when the holder cookie check fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    h.forgetBrowserKeyAtLogout.mockRejectedValue(new Error("db down"));
    await expect(logoutAction()).rejects.toThrow(/^REDIRECT \/$/);
    expect(h.endSession).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalledWith("[logout] holder cookie not checked:", "db down");
    error.mockRestore();
  });

  it("removes no push device when the no-JavaScript form posts its FormData", async () => {
    await expect(logoutAction(new FormData())).rejects.toThrow(/^REDIRECT \/$/);
    expect(h.removePushDevice).not.toHaveBeenCalled();
    expect(h.endSession).toHaveBeenCalledOnce();
  });
});
