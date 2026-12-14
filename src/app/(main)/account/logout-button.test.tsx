import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../../messages/fr.json";

const unsubscribeThisDevice = vi.fn();
vi.mock("@/lib/push-client", () => ({ unsubscribeThisDevice: () => unsubscribeThisDevice() }));
const logoutAction = vi.fn();
vi.mock("./actions", () => ({ logoutAction: (...a: unknown[]) => logoutAction(...a) }));

import { LogoutButton } from "./logout-button";

function view() {
  return render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <LogoutButton />
    </NextIntlClientProvider>,
  );
}

describe("LogoutButton", () => {
  beforeEach(() => {
    unsubscribeThisDevice.mockReset();
    logoutAction.mockReset();
  });
  afterEach(cleanup);

  it("is a submit button inside a form, so it works without JavaScript", () => {
    view();
    const button = screen.getByRole("button", { name: "Me déconnecter" });
    expect(button).toHaveAttribute("type", "submit");
    expect(button.closest("form")).not.toBeNull();
  });

  it("unsubscribes this device, then calls the action with its endpoint", async () => {
    const order: string[] = [];
    unsubscribeThisDevice.mockImplementation(async () => {
      order.push("unsubscribe");
      return "https://fcm.googleapis.com/x";
    });
    logoutAction.mockImplementation(async () => void order.push("logout"));
    view();
    await userEvent.click(screen.getByRole("button", { name: "Me déconnecter" }));
    await waitFor(() => expect(logoutAction).toHaveBeenCalledWith("https://fcm.googleapis.com/x"));
    expect(order).toEqual(["unsubscribe", "logout"]);
  });

  it("still logs out when unsubscribing throws", async () => {
    unsubscribeThisDevice.mockRejectedValue(new Error("no worker"));
    logoutAction.mockResolvedValue(undefined);
    view();
    await userEvent.click(screen.getByRole("button", { name: "Me déconnecter" }));
    await waitFor(() => expect(logoutAction).toHaveBeenCalledWith(null));
  });

  it("enables the button again when the action throws", async () => {
    unsubscribeThisDevice.mockResolvedValue(null);
    logoutAction.mockRejectedValue(new Error("network"));
    view();
    const button = screen.getByRole("button", { name: "Me déconnecter" });
    await userEvent.click(button);
    await waitFor(() => expect(logoutAction).toHaveBeenCalledOnce());
    await waitFor(() => expect(button).toBeEnabled());
  });
});
