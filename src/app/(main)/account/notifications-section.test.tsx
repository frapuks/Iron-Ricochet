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
const setAlertsEnabledAction = vi.fn();
vi.mock("./actions", () => ({ setAlertsEnabledAction: (...a: unknown[]) => setAlertsEnabledAction(...a) }));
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

function view(pushPublicKey: string | null, alertsEnabled = true) {
  return render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <NotificationsSection pushPublicKey={pushPublicKey} alertsEnabled={alertsEnabled} />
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

  it("hides the device row without a public key, and has no per-token link", () => {
    view(null);
    expect(screen.queryByText("Sur ce téléphone")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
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

  it("turns every alert off with the global switch, and hides the device row", async () => {
    currentPushSubscription.mockResolvedValue(null);
    setAlertsEnabledAction.mockResolvedValue({ ok: true });
    view("KEY");
    const global = screen.getByRole("switch", { name: "Recevoir les alertes de mes jetons" });
    expect(global).toHaveAttribute("aria-checked", "true");
    expect(await screen.findByText("Sur ce téléphone")).toBeInTheDocument();
    await userEvent.click(global);
    expect(setAlertsEnabledAction).toHaveBeenCalledWith(false);
    expect(global).toHaveAttribute("aria-checked", "false");
    expect(screen.queryByText("Sur ce téléphone")).toBeNull();
  });

  it("puts the global switch back when saving fails", async () => {
    currentPushSubscription.mockResolvedValue(null);
    setAlertsEnabledAction.mockResolvedValue({ error: "invalid" });
    view("KEY", false);
    const global = screen.getByRole("switch", { name: "Recevoir les alertes de mes jetons" });
    await userEvent.click(global);
    expect(setAlertsEnabledAction).toHaveBeenCalledWith(true);
    expect(global).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("Le réglage n’a pas pu être enregistré. Réessaie.")).toBeInTheDocument();
  });
});
