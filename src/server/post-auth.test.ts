import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  listAttachableHolders: vi.fn(),
  getBrowserKeyHash: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("./accounts", () => ({ listAttachableHolders: h.listAttachableHolders }));
vi.mock("./holder-session", () => ({ getBrowserKeyHash: h.getBrowserKeyHash }));

const { postAuthRedirect } = await import("./post-auth");

beforeEach(() => {
  h.listAttachableHolders.mockReset();
  h.getBrowserKeyHash.mockReset();
});

describe("postAuthRedirect", () => {
  it("goes to the attach screen when this browser has attachable holders", async () => {
    h.getBrowserKeyHash.mockResolvedValue("a".repeat(64));
    h.listAttachableHolders.mockResolvedValue([{ holderId: "h1" }]);
    await expect(postAuthRedirect("/j/4F7K-2QXM-H8TB/claim?scan=1")).rejects.toThrow(
      "REDIRECT /account/attach?next=%2Fj%2F4F7K-2QXM-H8TB%2Fclaim%3Fscan%3D1",
    );
  });

  it("falls back to /tokens for an unsafe next when there is nothing to attach", async () => {
    h.getBrowserKeyHash.mockResolvedValue("a".repeat(64));
    h.listAttachableHolders.mockResolvedValue([]);
    await expect(postAuthRedirect("//evil.com")).rejects.toThrow("REDIRECT /tokens");
  });

  it("goes straight to next without a browser cookie", async () => {
    h.getBrowserKeyHash.mockResolvedValue(null);
    await expect(postAuthRedirect("/j/4F7K-2QXM-H8TB")).rejects.toThrow("REDIRECT /j/4F7K-2QXM-H8TB");
    expect(h.listAttachableHolders).not.toHaveBeenCalled();
  });
});
