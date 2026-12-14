import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../../../messages/fr.json";

const stopEmailAlertsAction = vi.fn();
vi.mock("./actions", () => ({ stopEmailAlertsAction: (...a: unknown[]) => stopEmailAlertsAction(...a) }));

import { StopButton } from "./stop-button";

describe("StopButton", () => {
  afterEach(cleanup);

  it("stops the emails of the key and confirms", async () => {
    stopEmailAlertsAction.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(
      <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
        <StopButton unsubscribeKey="the-key" />
      </NextIntlClientProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Arrêter les emails" }));
    expect(stopEmailAlertsAction).toHaveBeenCalledWith("the-key");
    expect(await screen.findByText("C’est noté : plus d’email pour ce jeton.")).toBeInTheDocument();
  });

  it("says the link is invalid when the server refuses", async () => {
    stopEmailAlertsAction.mockResolvedValue({ error: "invalid" });
    const user = userEvent.setup();
    render(
      <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
        <StopButton unsubscribeKey="bad" />
      </NextIntlClientProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Arrêter les emails" }));
    expect(await screen.findByText("Ce lien n’est plus valable.")).toBeInTheDocument();
  });

  it("says so and keeps the button when the action throws", async () => {
    stopEmailAlertsAction.mockRejectedValue(new Error("network"));
    const user = userEvent.setup();
    render(
      <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
        <StopButton unsubscribeKey="the-key" />
      </NextIntlClientProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Arrêter les emails" }));
    expect(await screen.findByText("Le réglage n’a pas pu être enregistré. Réessaie.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Arrêter les emails" })).toBeEnabled();
  });
});
