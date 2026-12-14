import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  hasReceivedToken: vi.fn(),
  getTokenAlerts: vi.fn(),
}));
vi.mock("@/server/current-user", () => ({ getCurrentUser: h.getCurrentUser }));
vi.mock("@/server/alerts", () => ({ hasReceivedToken: h.hasReceivedToken, getTokenAlerts: h.getTokenAlerts }));
vi.mock("@/server/push", () => ({ getPushPublicKey: () => "KEY" }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("./alert-controls", () => ({ AlertControls: () => null }));

import { AlertsSection } from "./alerts-section";

describe("AlertsSection", () => {
  beforeEach(() => {
    for (const f of Object.values(h)) f.mockReset();
    h.getCurrentUser.mockResolvedValue({ id: "U", emailVerified: true });
    h.getTokenAlerts.mockResolvedValue({ push: false, email: false });
  });

  it("renders nothing when logged out", async () => {
    h.getCurrentUser.mockResolvedValue(null);
    expect(await AlertsSection({ code: "C", tokenId: "T" })).toBeNull();
  });

  it("renders nothing for an account that never received the token (a browser-key-only holder)", async () => {
    h.hasReceivedToken.mockResolvedValue(false);
    expect(await AlertsSection({ code: "C", tokenId: "T" })).toBeNull();
    expect(h.hasReceivedToken).toHaveBeenCalledWith("U", "T");
    expect(h.getTokenAlerts).not.toHaveBeenCalled();
  });

  it("renders the switches for an account that received the token", async () => {
    h.hasReceivedToken.mockResolvedValue(true);
    expect(await AlertsSection({ code: "C", tokenId: "T" })).not.toBeNull();
    expect(h.getTokenAlerts).toHaveBeenCalledWith("U", "T");
  });
});
