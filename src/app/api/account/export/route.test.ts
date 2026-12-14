import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ getCurrentUser: vi.fn(), buildAccountExport: vi.fn() }));
vi.mock("@/server/current-user", () => ({ getCurrentUser: h.getCurrentUser }));
vi.mock("@/server/profile", () => ({ buildAccountExport: h.buildAccountExport }));

const { GET } = await import("./route");

beforeEach(() => {
  for (const f of Object.values(h)) f.mockReset();
});

describe("GET /api/account/export", () => {
  it("answers 401 when logged out", async () => {
    h.getCurrentUser.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
    expect(h.buildAccountExport).not.toHaveBeenCalled();
  });

  it("downloads the export as JSON", async () => {
    h.getCurrentUser.mockResolvedValue({ id: "U" });
    h.buildAccountExport.mockResolvedValue({ exportedAt: "x" });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    expect(res.headers.get("Content-Disposition")).toMatch(/attachment; filename="ricochet-mes-donnees-\d{4}-\d{2}-\d{2}\.json"/);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ exportedAt: "x" });
  });
});
