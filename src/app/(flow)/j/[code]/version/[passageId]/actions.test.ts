import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  addGiverStory: vi.fn(),
  getViewerIdentity: vi.fn(),
  notifyInBackground: vi.fn(),
  planGiverVersion: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT ${url}`);
  }),
}));
vi.mock("next/navigation", () => ({ redirect: h.redirect }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr" }));
vi.mock("@/server/claim", () => ({ addGiverStory: h.addGiverStory }));
vi.mock("@/server/viewer-identity", () => ({ getViewerIdentity: h.getViewerIdentity }));
vi.mock("@/server/notification-fanout", () => ({
  notifyInBackground: h.notifyInBackground,
  planGiverVersion: h.planGiverVersion,
}));

const { addVersionAction } = await import("./actions");

beforeEach(() => {
  h.addGiverStory.mockReset();
  h.getViewerIdentity.mockReset();
  h.getViewerIdentity.mockResolvedValue({ keyHash: "a".repeat(64), user: null });
  h.notifyInBackground.mockClear();
  h.planGiverVersion.mockReset();
  h.redirect.mockClear();
});

describe("addVersionAction", () => {
  it("tells the receiver once, then redirects to the token", async () => {
    h.addGiverStory.mockResolvedValue({ ok: true, code: "4F7K-2QXM-H8TB" });
    await expect(addVersionAction("p1", "Ma version")).rejects.toThrow(/^REDIRECT \/j\/4F7K-2QXM-H8TB$/);
    expect(h.notifyInBackground).toHaveBeenCalledTimes(1);
    const plan = h.notifyInBackground.mock.calls[0][0] as () => Promise<unknown>;
    await plan();
    expect(h.planGiverVersion).toHaveBeenCalledWith("p1");
  });

  it("notifies nobody when the version is refused", async () => {
    h.addGiverStory.mockResolvedValue({ ok: false, reason: "alreadyExists" });
    expect(await addVersionAction("p1", "Ma version")).toEqual({ error: "alreadyExists" });
    expect(h.notifyInBackground).not.toHaveBeenCalled();
  });

  it("notifies nobody without a browser key or an account", async () => {
    h.getViewerIdentity.mockResolvedValue({ keyHash: null, user: null });
    expect(await addVersionAction("p1", "Ma version")).toEqual({ error: "notGiver" });
    expect(h.addGiverStory).not.toHaveBeenCalled();
    expect(h.notifyInBackground).not.toHaveBeenCalled();
  });
});
