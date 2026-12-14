import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../../messages/fr.json";
import type { PushEnv } from "@/lib/push-support";

const unsubscribeThisDevice = vi.fn();
const currentPushSubscription = vi.fn();
const subscribeThisDevice = vi.fn();
vi.mock("@/lib/push-client", () => ({
  unsubscribeThisDevice: () => unsubscribeThisDevice(),
  currentPushSubscription: () => currentPushSubscription(),
  subscribeThisDevice: (...a: unknown[]) => subscribeThisDevice(...a),
}));
const removePushDeviceAction = vi.fn();
const savePushDeviceAction = vi.fn();
vi.mock("@/app/(main)/tokens/actions", () => ({
  removePushDeviceAction: (...a: unknown[]) => removePushDeviceAction(...a),
  savePushDeviceAction: (...a: unknown[]) => savePushDeviceAction(...a),
}));
let env: PushEnv;
const READY: PushEnv = {
  userAgent: "Chrome",
  platform: "Linux",
  maxTouchPoints: 0,
  standalone: false,
  hasServiceWorker: true,
  hasPushManager: true,
  permission: "default",
};
vi.mock("@/lib/push-support", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/push-support")>()),
  readPushEnv: () => env,
}));

import { NotificationsSection } from "./notifications-section";

function view(pushPublicKey: string | null) {
  return render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <NotificationsSection pushPublicKey={pushPublicKey} />
    </NextIntlClientProvider>,
  );
}

describe("NotificationsSection", () => {
  beforeEach(() => {
    unsubscribeThisDevice.mockReset();
    currentPushSubscription.mockReset();
    removePushDeviceAction.mockReset();
    subscribeThisDevice.mockReset();
    env = READY;
  });
  afterEach(cleanup);

  it("hides the device row without a public key but keeps the per-token link", () => {
    view(null);
    expect(screen.queryByText("Sur ce téléphone")).toBeNull();
    expect(screen.getByRole("link", { name: "Réglages jeton par jeton" })).toHaveAttribute("href", "/tokens");
  });

  it("turns this device off: unsubscribes, then removes the endpoint", async () => {
    currentPushSubscription.mockResolvedValue({ endpoint: "https://push.example/1", keys: { p256dh: "p", auth: "a" } });
    unsubscribeThisDevice.mockResolvedValue("https://push.example/1");
    removePushDeviceAction.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    view("KEY");
    await user.click(await screen.findByRole("button", { name: "Désactiver" }));
    expect(unsubscribeThisDevice).toHaveBeenCalled();
    expect(removePushDeviceAction).toHaveBeenCalledWith("https://push.example/1");
    expect(await screen.findByRole("button", { name: "Activer" })).toBeInTheDocument();
  });

  it("offers to turn this device on when it has no subscription", async () => {
    currentPushSubscription.mockResolvedValue(null);
    view("KEY");
    expect(await screen.findByRole("button", { name: "Activer" })).toBeInTheDocument();
  });

  it("says once that notifications are blocked after a denied prompt", async () => {
    currentPushSubscription.mockResolvedValue(null);
    subscribeThisDevice.mockImplementation(async () => {
      env = { ...READY, permission: "denied" };
      return "denied";
    });
    const user = userEvent.setup();
    view("KEY");
    await user.click(await screen.findByRole("button", { name: "Activer" }));
    expect(
      screen.getAllByText("Les notifications sont bloquées pour ce site dans les réglages de ton navigateur."),
    ).toHaveLength(1);
  });
});
