import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  openNotification: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("@/server/current-user", () => ({ getCurrentUser: h.getCurrentUser }));
vi.mock("@/server/notifications", () => ({
  openNotification: h.openNotification,
  markAllNotificationsRead: h.markAllNotificationsRead,
}));
vi.mock("next/cache", () => ({ revalidatePath: h.revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));

const { openNotificationAction, markAllReadAction } = await import("./actions");

beforeEach(() => {
  for (const f of Object.values(h)) f.mockReset();
  h.getCurrentUser.mockResolvedValue({ id: "U" });
});

describe("openNotificationAction", () => {
  it("sends a logged-out visitor to the login", async () => {
    h.getCurrentUser.mockResolvedValue(null);
    await expect(openNotificationAction("x")).rejects.toThrow("REDIRECT /login?next=%2Fnotifications");
    expect(h.openNotification).not.toHaveBeenCalled();
  });

  it("redirects to the link of the opened notification, for the current user only", async () => {
    h.openNotification.mockResolvedValue("/j/ABCD-EFGH-JKLM");
    await expect(openNotificationAction("x")).rejects.toThrow("REDIRECT /j/ABCD-EFGH-JKLM");
    expect(h.openNotification).toHaveBeenCalledWith("U", "x");
    expect(h.revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("coerces a hostile id to a string", async () => {
    h.openNotification.mockResolvedValue("/notifications");
    await expect(openNotificationAction({ a: 1 })).rejects.toThrow("REDIRECT /notifications");
    expect(h.openNotification).toHaveBeenCalledWith("U", "[object Object]");
  });
});

describe("markAllReadAction", () => {
  it("marks the current user's notifications read", async () => {
    await markAllReadAction();
    expect(h.markAllNotificationsRead).toHaveBeenCalledWith("U");
    expect(h.revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("does nothing when logged out", async () => {
    h.getCurrentUser.mockResolvedValue(null);
    await markAllReadAction();
    expect(h.markAllNotificationsRead).not.toHaveBeenCalled();
  });
});
