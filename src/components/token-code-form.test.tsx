import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../messages/fr.json";
vi.mock("@/app/lookup/actions", () => ({ lookupToken: async () => ({}) }));
import { TokenCodeForm } from "./token-code-form";

function renderForm() {
  return render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <TokenCodeForm id="home-code" />
    </NextIntlClientProvider>,
  );
}

const boxes = (container: HTMLElement) =>
  [...container.querySelectorAll("[aria-hidden] span.aspect-square")].map((b) => b.textContent);

describe("TokenCodeForm", () => {
  afterEach(cleanup);

  it("fills one box per character, in uppercase, without the dashes", async () => {
    const { container } = renderForm();
    await userEvent.setup().type(screen.getByLabelText("J'ai reçu un jeton"), "4f7k-2q");
    expect(boxes(container)).toEqual(["4", "F", "7", "K", "2", "Q", "", "", "", "", "", ""]);
    expect(screen.getByRole("button", { name: "Voir le jeton" })).toBeDisabled();
  });

  it("fills every box from a pasted code and enables the button", async () => {
    const { container } = renderForm();
    const user = userEvent.setup();
    await user.click(screen.getByLabelText("J'ai reçu un jeton"));
    await user.paste("4f7k 2qxm h8tb");
    expect(boxes(container).join("")).toBe("4F7K2QXMH8TB");
    expect(screen.getByRole("button", { name: "Voir le jeton" })).toBeEnabled();
  });

  it("replaces what was there when a code or a link is pasted", async () => {
    const { container } = renderForm();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("J'ai reçu un jeton"), "ABCD");
    await user.paste("https://ricochet.example/j/4f7k-2qxm-h8tb");
    expect(boxes(container).join("")).toBe("4F7K2QXMH8TB");
  });

  it("lets 12 characters be sent even when no code can hold them", async () => {
    renderForm();
    await userEvent.setup().type(screen.getByLabelText("J'ai reçu un jeton"), "OOOO-1111-IIII");
    expect(screen.getByRole("button", { name: "Voir le jeton" })).toBeEnabled();
  });

  it("empties the last box on backspace", async () => {
    const { container } = renderForm();
    await userEvent.setup().type(screen.getByLabelText("J'ai reçu un jeton"), "4F7{Backspace}");
    expect(boxes(container).slice(0, 3)).toEqual(["4", "F", ""]);
  });
});
