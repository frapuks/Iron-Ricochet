import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  claimToken: vi.fn(),
  getCurrentUser: vi.fn(),
  notifyInBackground: vi.fn(),
  planNewPassage: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT ${url}`);
  }),
}));
vi.mock("next/navigation", () => ({ redirect: h.redirect }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr" }));
vi.mock("@/server/claim", () => ({ claimToken: h.claimToken }));
vi.mock("@/server/current-user", () => ({ getCurrentUser: h.getCurrentUser }));
vi.mock("@/server/holder-session", () => ({ issueBrowserKey: async () => "a".repeat(64) }));
vi.mock("@/server/notification-fanout", () => ({
  notifyInBackground: h.notifyInBackground,
  planNewPassage: h.planNewPassage,
}));

const { claimAction } = await import("./actions");

const input = {
  pseudonym: "Alice",
  text: "Merci pour tout",
  date: "2026-12-14",
  precision: "EXACT" as const,
  lat: 48.58,
  lng: 7.75,
  locationLabel: "Strasbourg",
  consent: false,
  ageConfirmed: true as const,
};

beforeEach(() => {
  h.claimToken.mockReset();
  h.getCurrentUser.mockReset();
  h.getCurrentUser.mockResolvedValue(null);
  h.redirect.mockClear();
  h.notifyInBackground.mockClear();
  h.planNewPassage.mockReset();
});

describe("claimAction", () => {
  it("maps a tooMany refusal to its error", async () => {
    h.claimToken.mockResolvedValue({ ok: false, reason: "tooMany" });
    expect(await claimAction("4F7K-2QXM-H8TB", input)).toEqual({ error: "tooMany" });
  });

  it("redirects to the canonical code returned by the claim, not the client's input", async () => {
    h.claimToken.mockResolvedValue({ ok: true, code: "4F7K-2QXM-H8TB", passageNumber: 1, passageId: "p1" });
    await expect(claimAction("4f7k2qxmh8tb", input)).rejects.toThrow(/^REDIRECT \/j\/4F7K-2QXM-H8TB\/thanks$/);
  });

  it("sends a wantsAccount claim to the account block when nobody is logged in", async () => {
    h.claimToken.mockResolvedValue({ ok: true, code: "4F7K-2QXM-H8TB", passageNumber: 1, passageId: "p1" });
    await expect(claimAction("4F7K-2QXM-H8TB", input, { wantsAccount: true })).rejects.toThrow(
      /^REDIRECT \/j\/4F7K-2QXM-H8TB\/thanks\?account=1$/,
    );
  });

  it("skips the account block when someone is logged in, and claims as that user", async () => {
    h.getCurrentUser.mockResolvedValue({ id: "u1" });
    h.claimToken.mockResolvedValue({ ok: true, code: "4F7K-2QXM-H8TB", passageNumber: 1, passageId: "p1" });
    await expect(claimAction("4F7K-2QXM-H8TB", input, { wantsAccount: true })).rejects.toThrow(
      /^REDIRECT \/j\/4F7K-2QXM-H8TB\/thanks$/,
    );
    expect(h.claimToken.mock.calls[0][2]).toEqual({ keyHash: "a".repeat(64), userId: "u1" });
  });

  it("notifies the followers of the new passage once, before redirecting", async () => {
    h.claimToken.mockResolvedValue({ ok: true, code: "4F7K-2QXM-H8TB", passageNumber: 2, passageId: "p2" });
    await expect(claimAction("4F7K-2QXM-H8TB", input)).rejects.toThrow(/^REDIRECT /);
    expect(h.notifyInBackground).toHaveBeenCalledTimes(1);
    const plan = h.notifyInBackground.mock.calls[0][0] as () => Promise<unknown>;
    await plan();
    expect(h.planNewPassage).toHaveBeenCalledWith("p2");
  });

  it("notifies nobody when the claim is refused", async () => {
    h.claimToken.mockResolvedValue({ ok: false, reason: "currentHolder" });
    expect(await claimAction("4F7K-2QXM-H8TB", input)).toEqual({ error: "currentHolder" });
    expect(h.notifyInBackground).not.toHaveBeenCalled();
  });

  it("refuses a non-string code as invalid without claiming", async () => {
    expect(await claimAction(42 as unknown as string, input)).toEqual({ error: "invalid" });
    expect(h.claimToken).not.toHaveBeenCalled();
  });
});
