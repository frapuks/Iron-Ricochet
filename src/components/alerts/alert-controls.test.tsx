import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../messages/fr.json";
import type { PushEnv } from "@/lib/push-support";

const calls: string[] = [];
const subscribeThisDevice = vi.fn();
const savePushDeviceAction = vi.fn();
const setTokenAlertAction = vi.fn();
vi.mock("@/lib/push-client", () => ({
  subscribeThisDevice: (...a: unknown[]) => {
    calls.push("subscribe");
    return subscribeThisDevice(...a);
  },
}));
vi.mock("@/app/(main)/tokens/actions", () => ({
  savePushDeviceAction: (...a: unknown[]) => {
    calls.push("save");
    return savePushDeviceAction(...a);
  },
  setTokenAlertAction: (...a: unknown[]) => {
    calls.push("set");
    return setTokenAlertAction(...a);
  },
}));

let env: PushEnv;
vi.mock("@/lib/push-support", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/push-support")>()),
  readPushEnv: () => env,
}));

import { AlertControls } from "./alert-controls";

const READY: PushEnv = {
  userAgent: "Chrome",
  platform: "Linux",
  maxTouchPoints: 0,
  standalone: false,
  hasServiceWorker: true,
  hasPushManager: true,
  permission: "default",
};
const SUB = { endpoint: "https://push.example/1", keys: { p256dh: "p", auth: "a" } };

function view(props: Partial<React.ComponentProps<typeof AlertControls>> = {}) {
  return render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <AlertControls
        code="CODE"
        initial={{ push: false, email: false }}
        pushPublicKey="KEY"
        emailVerified
        variant="compact"
        {...props}
      />
    </NextIntlClientProvider>,
  );
}

describe("AlertControls", () => {
  beforeEach(() => {
    env = READY;
    calls.length = 0;
    subscribeThisDevice.mockReset();
    savePushDeviceAction.mockReset();
    setTokenAlertAction.mockReset();
  });
  afterEach(cleanup);

  it("hides the push control without a public key but keeps the email one", () => {
    view({ pushPublicKey: null });
    expect(screen.queryByRole("switch", { name: "Notification" })).toBeNull();
    expect(screen.getByRole("switch", { name: "Email" })).toBeInTheDocument();
  });

  it("replaces the push control by the home-screen help on a non-installed iPhone", async () => {
    env = { ...READY, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)", platform: "iPhone" };
    view();
    expect(await screen.findByText("Ajoute le site à ton écran d'accueil pour recevoir les notifications")).toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "Notification" })).toBeNull();
  });

  it("disables Email with the reason while the address is unverified and the alert is off", () => {
    view({ emailVerified: false });
    expect(screen.getByRole("switch", { name: "Email" })).toBeDisabled();
    expect(screen.getByText("Confirme ton adresse email pour recevoir les alertes par email.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Mon compte" })).toHaveAttribute("href", "/account");
  });

  it("keeps Email usable to turn it off while unverified", () => {
    view({ emailVerified: false, initial: { push: false, email: true } });
    expect(screen.getByRole("switch", { name: "Email" })).toBeEnabled();
  });

  it("subscribes this device, saves it, then turns the token alert on", async () => {
    subscribeThisDevice.mockResolvedValue(SUB);
    savePushDeviceAction.mockResolvedValue({ ok: true });
    setTokenAlertAction.mockResolvedValue({ ok: true, alerts: { push: true, email: false } });
    const user = userEvent.setup();
    view();
    await user.click(await screen.findByRole("switch", { name: "Notification" }));
    expect(calls).toEqual(["subscribe", "save", "set"]);
    expect(subscribeThisDevice).toHaveBeenCalledWith("KEY");
    expect(savePushDeviceAction).toHaveBeenCalledWith(SUB);
    expect(setTokenAlertAction).toHaveBeenCalledWith("CODE", "push", true);
    expect(screen.getByRole("switch", { name: "Notification" })).toHaveAttribute("aria-checked", "true");
  });

  it("restores the state and says so when the server refuses", async () => {
    subscribeThisDevice.mockResolvedValue(SUB);
    savePushDeviceAction.mockResolvedValue({ ok: true });
    setTokenAlertAction.mockResolvedValue({ error: "notHolder" });
    const user = userEvent.setup();
    view();
    await user.click(await screen.findByRole("switch", { name: "Notification" }));
    expect(screen.getByRole("switch", { name: "Notification" })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("Le réglage n’a pas pu être enregistré. Réessaie.")).toBeInTheDocument();
  });

  it("shows the blocked line and sets nothing when the permission is denied", async () => {
    subscribeThisDevice.mockResolvedValue("denied");
    const user = userEvent.setup();
    view();
    await user.click(await screen.findByRole("switch", { name: "Notification" }));
    expect(screen.getByText("Les notifications sont bloquées pour ce site dans les réglages de ton navigateur.")).toBeInTheDocument();
    expect(setTokenAlertAction).not.toHaveBeenCalled();
    expect(screen.getByRole("switch", { name: "Notification" })).toHaveAttribute("aria-checked", "false");
  });

  it("turns push off with the token setting only", async () => {
    setTokenAlertAction.mockResolvedValue({ ok: true, alerts: { push: false, email: false } });
    const user = userEvent.setup();
    view({ initial: { push: true, email: false } });
    await user.click(await screen.findByRole("switch", { name: "Notification" }));
    expect(calls).toEqual(["set"]);
    expect(setTokenAlertAction).toHaveBeenCalledWith("CODE", "push", false);
  });

  it("renders switches in the switches variant", async () => {
    view({ variant: "switches" });
    expect(await screen.findByRole("switch", { name: "Notification sur ce téléphone" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Email" })).toBeInTheDocument();
  });

  it("restores the state and says so when the action throws", async () => {
    setTokenAlertAction.mockRejectedValue(new Error("network"));
    const user = userEvent.setup();
    view({ initial: { push: false, email: false } });
    await user.click(screen.getByRole("switch", { name: "Email" }));
    expect(screen.getByRole("switch", { name: "Email" })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("switch", { name: "Email" })).toBeEnabled();
    expect(screen.getByText("Le réglage n’a pas pu être enregistré. Réessaie.")).toBeInTheDocument();
  });

  it.each([
    ["denied", { ...READY, permission: "denied" as const }, "Les notifications sont bloquées pour ce site dans les réglages de ton navigateur."],
    ["unsupported", { ...READY, hasPushManager: false }, "Ce navigateur ne peut pas recevoir de notifications."],
  ])("disables Notification with one reason line when push is %s", async (_, blocked, reason) => {
    env = blocked;
    view();
    expect(await screen.findByRole("switch", { name: "Notification" })).toBeDisabled();
    expect(screen.getAllByText(reason)).toHaveLength(1);
  });

  it("leaves the push reason to the page when reasons is off", async () => {
    env = { ...READY, permission: "denied" };
    view({ reasons: false });
    expect(await screen.findByRole("switch", { name: "Notification" })).toBeDisabled();
    expect(screen.queryByText("Les notifications sont bloquées pour ce site dans les réglages de ton navigateur.")).toBeNull();
  });

  it("leaves the home-screen help to the page when reasons is off", async () => {
    env = { ...READY, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)", platform: "iPhone" };
    view({ reasons: false });
    expect(await screen.findByRole("switch", { name: "Email" })).toBeInTheDocument();
    expect(screen.queryByText("Ajoute le site à ton écran d'accueil pour recevoir les notifications")).toBeNull();
  });
});

describe("AlertControls with the global switch off", () => {
  beforeEach(() => {
    env = READY;
  });
  afterEach(cleanup);

  it("greys every switch and says where to turn alerts back on", () => {
    view({ alertsOff: true, initial: { push: true, email: false } });
    expect(screen.getByRole("switch", { name: "Notification" })).toBeDisabled();
    expect(screen.getByRole("switch", { name: "Email" })).toBeDisabled();
    expect(screen.getByText("Les alertes sont coupées dans ton compte.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Les réactiver" })).toHaveAttribute("href", "/account");
  });
});

