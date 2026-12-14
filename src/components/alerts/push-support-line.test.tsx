import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../messages/fr.json";
import type { PushEnv } from "@/lib/push-support";

let env: PushEnv;
vi.mock("@/lib/push-support", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/push-support")>()),
  readPushEnv: () => env,
}));

import { PushSupportLine } from "./push-support-line";

const READY: PushEnv = {
  userAgent: "Chrome",
  platform: "Linux",
  maxTouchPoints: 0,
  standalone: false,
  hasServiceWorker: true,
  hasPushManager: true,
  permission: "default",
};
const IOS_HELP = "Ajoute le site à ton écran d'accueil pour recevoir les notifications";
const DENIED = "Les notifications sont bloquées pour ce site dans les réglages de ton navigateur.";
const UNSUPPORTED = "Ce navigateur ne peut pas recevoir de notifications.";

function view(pushPublicKey: string | null) {
  return render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <PushSupportLine pushPublicKey={pushPublicKey} />
    </NextIntlClientProvider>,
  );
}

describe("PushSupportLine", () => {
  afterEach(cleanup);

  it.each([
    ["a non-installed iPhone", { ...READY, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)", platform: "iPhone" }, IOS_HELP],
    ["a denied permission", { ...READY, permission: "denied" as const }, DENIED],
    ["a browser without push", { ...READY, hasPushManager: false }, UNSUPPORTED],
  ])("says why once for %s", (_, blocked, line) => {
    env = blocked;
    view("KEY");
    expect(screen.getAllByText(line)).toHaveLength(1);
  });

  it("says nothing when push works", () => {
    env = READY;
    const { container } = view("KEY");
    expect(container).toBeEmptyDOMElement();
  });

  it("says nothing without a public key", () => {
    env = { ...READY, permission: "denied" };
    const { container } = view(null);
    expect(container).toBeEmptyDOMElement();
  });
});
