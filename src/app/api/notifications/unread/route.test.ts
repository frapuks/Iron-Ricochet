import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ getCurrentUser: vi.fn(), hasUnreadNotifications: vi.fn() }));
vi.mock("@/server/current-user", () => ({ getCurrentUser: h.getCurrentUser }));
vi.mock("@/server/notifications", () => ({ hasUnreadNotifications: h.hasUnreadNotifications }));

const { GET } = await import("./route");

beforeEach(() => {
  for (const f of Object.values(h)) f.mockReset();
});

describe("GET /api/notifications/unread", () => {
  it("answers false and no-store when logged out, without touching the database", async () => {
    h.getCurrentUser.mockResolvedValue(null);
    const res = await GET();
    expect(await res.json()).toEqual({ unread: false });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(h.hasUnreadNotifications).not.toHaveBeenCalled();
  });

  it("answers whether the user has unread notifications", async () => {
    h.getCurrentUser.mockResolvedValue({ id: "U" });
    h.hasUnreadNotifications.mockResolvedValue(true);
    const res = await GET();
    expect(await res.json()).toEqual({ unread: true });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(h.hasUnreadNotifications).toHaveBeenCalledWith("U");
  });
});
