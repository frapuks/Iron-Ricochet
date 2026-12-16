import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../../messages/fr.json";

const { sendFeedbackAction } = vi.hoisted(() => ({ sendFeedbackAction: vi.fn() }));
vi.mock("./actions", () => ({ sendFeedbackAction }));
import { FeedbackButton } from "./feedback-dialog";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

async function openDialog(verified = true) {
  const user = userEvent.setup();
  render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <FeedbackButton verified={verified} />
    </NextIntlClientProvider>,
  );
  await user.click(screen.getByRole("button", { name: "Écris-nous" }));
  return user;
}

describe("FeedbackButton", () => {
  afterEach(() => {
    cleanup();
    sendFeedbackAction.mockReset();
  });

  it("opens the form in a dialog, with « Envoyer » greyed out until it is complete", async () => {
    const user = await openDialog();
    expect(screen.getByRole("dialog", { name: "Écris-nous" })).toBeInTheDocument();
    const send = screen.getByRole("button", { name: "Envoyer" });
    expect(send).toBeDisabled();
    expect(screen.getByText("Choisis le sujet et écris ton message.")).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Un bug" }));
    expect(screen.getByText("Écris ton message.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Ton message"), "Le bouton ne marche pas");
    expect(send).toBeEnabled();
  });

  it("sends the subject and the message, thanks, and starts empty when opened again", async () => {
    sendFeedbackAction.mockResolvedValue({ ok: true });
    const user = await openDialog();
    await user.click(screen.getByRole("radio", { name: "Une idée" }));
    await user.type(screen.getByLabelText("Ton message"), "Une carte plus grande");
    await user.click(screen.getByRole("button", { name: "Envoyer" }));
    expect(sendFeedbackAction).toHaveBeenCalledWith({ kind: "idea", message: "Une carte plus grande" });
    expect(await screen.findByRole("status")).toHaveTextContent("Merci ! Ton message est parti");

    await user.click(screen.getAllByRole("button", { name: "Fermer" }).at(-1)!);
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Écris-nous" }));
    expect(screen.getByLabelText("Ton message")).toHaveValue("");
  });

  it("closes on a tap on the backdrop, but not when a text selection ends there", async () => {
    await openDialog();
    const dialog = screen.getByRole("dialog");
    fireEvent.pointerDown(screen.getByLabelText("Ton message"));
    fireEvent.click(dialog);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.pointerDown(dialog);
    fireEvent.click(dialog);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks to confirm the address first, since replies go there", async () => {
    await openDialog(false);
    expect(screen.getByRole("button", { name: "Envoyer" })).toBeDisabled();
    expect(screen.getByText("Confirme d'abord ton adresse email : c'est là qu'on te répondra.")).toBeInTheDocument();
  });

  it("keeps the message when the limit is reached", async () => {
    sendFeedbackAction.mockResolvedValue({ error: "throttled" });
    const user = await openDialog();
    await user.click(screen.getByRole("radio", { name: "Autre chose" }));
    await user.type(screen.getByLabelText("Ton message"), "Bonjour");
    await user.click(screen.getByRole("button", { name: "Envoyer" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Réessaie dans une heure.");
    expect(screen.getByLabelText("Ton message")).toHaveValue("Bonjour");
  });
});
