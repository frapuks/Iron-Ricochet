import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  markTokenSeen: vi.fn(),
  findToken: vi.fn(),
  countPassages: vi.fn(),
}));
vi.mock("@/server/current-user", () => ({ getCurrentUser: h.getCurrentUser }));
vi.mock("@/server/my-tokens", () => ({ markTokenSeen: h.markTokenSeen }));
vi.mock("@/lib/db", () => ({
  db: { token: { findUnique: h.findToken }, passage: { count: h.countPassages } },
}));

const { markTokenSeenAction } = await import("./actions");

beforeEach(() => {
  for (const f of Object.values(h)) f.mockReset();
  h.getCurrentUser.mockResolvedValue({ id: "U" });
  h.findToken.mockResolvedValue({ id: "T" });
  h.countPassages.mockResolvedValue(1);
});

describe("markTokenSeenAction", () => {
  it("marks the token seen for a user who received a passage of it", async () => {
    await markTokenSeenAction("4F7K-2QXM-H8TB");
    expect(h.markTokenSeen).toHaveBeenCalledWith("U", "T");
  });

  it("does nothing when logged out", async () => {
    h.getCurrentUser.mockResolvedValue(null);
    await markTokenSeenAction("4F7K-2QXM-H8TB");
    expect(h.markTokenSeen).not.toHaveBeenCalled();
  });

  it("does nothing for a stranger to the token", async () => {
    h.countPassages.mockResolvedValue(0);
    await markTokenSeenAction("4F7K-2QXM-H8TB");
    expect(h.markTokenSeen).not.toHaveBeenCalled();
  });

  it("does nothing for an unknown code", async () => {
    h.findToken.mockResolvedValue(null);
    await markTokenSeenAction("4F7K-2QXM-H8TB");
    expect(h.markTokenSeen).not.toHaveBeenCalled();
  });

  it("does nothing for a non-string code", async () => {
    await markTokenSeenAction(123 as unknown as string);
    expect(h.markTokenSeen).not.toHaveBeenCalled();
    expect(h.findToken).not.toHaveBeenCalled();
  });
});
