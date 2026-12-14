import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../messages/fr.json";

const reportAction = vi.fn();
vi.mock("@/app/(main)/j/[code]/report-actions", () => ({ reportAction: (...a: unknown[]) => reportAction(...a) }));
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { ReportButton } from "./report-sheet";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

async function open(props: Partial<React.ComponentProps<typeof ReportButton>> = {}) {
  const user = userEvent.setup();
  render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <ReportButton storyId="s1" authorRole="RECEIVER" loggedIn={false} {...props} />
    </NextIntlClientProvider>,
  );
  await user.click(screen.getByRole("button", { name: "Signaler" }));
  return user;
}

describe("ReportButton sheet", () => {
  // Braces: a function returned by beforeEach runs as a cleanup hook, and mockReset returns the mock.
  beforeEach(() => {
    reportAction.mockReset();
  });
  afterEach(cleanup);

  it("disables « Envoyer » and says what is missing when logged out", async () => {
    await open();
    expect(screen.getByRole("button", { name: "Envoyer" })).toBeDisabled();
    expect(screen.getByText("Pour envoyer : choisis un motif, explique en quelques mots et indique ton email.")).toBeInTheDocument();
  });

  it("submits the filled form", async () => {
    reportAction.mockResolvedValue({ ok: true, hidden: false });
    const user = await open();
    await user.click(screen.getByRole("radio", { name: "Ce récit me concerne" }));
    await user.type(screen.getByLabelText("Explique pourquoi tu signales"), "Je suis Sophie, mon adresse apparaît.");
    await user.type(screen.getByLabelText("Ton email"), "sophie@mail.fr");
    const send = screen.getByRole("button", { name: "Envoyer" });
    expect(send).toBeEnabled();
    await user.click(send);
    expect(reportAction).toHaveBeenCalledWith({
      storyId: "s1",
      reason: "CONCERNS_ME",
      explanation: "Je suis Sophie, mon adresse apparaît.",
      email: "sophie@mail.fr",
    });
    expect(await screen.findByText("Merci, nous allons examiner ce signalement.")).toBeInTheDocument();
    expect(screen.queryByText("Ce contenu est masqué en attendant notre vérification.")).not.toBeInTheDocument();
  });

  it("tells when the content got hidden, and refreshes on close", async () => {
    reportAction.mockResolvedValue({ ok: true, hidden: true });
    const user = await open({ loggedIn: true });
    await user.click(screen.getByRole("radio", { name: "Autre" }));
    await user.type(screen.getByLabelText("Explique pourquoi tu signales"), "Une explication assez longue.");
    await user.click(screen.getByRole("button", { name: "Envoyer" }));
    expect(await screen.findByText("Ce contenu est masqué en attendant notre vérification.")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Fermer" }).at(-1)!);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("has no email field when logged in", async () => {
    await open({ loggedIn: true });
    expect(screen.queryByLabelText("Ton email")).not.toBeInTheDocument();
    expect(screen.getByText("Pour envoyer : choisis un motif et explique en quelques mots.")).toBeInTheDocument();
  });

  it("hides the abusive claim reason for a giver story", async () => {
    await open({ authorRole: "GIVER" });
    expect(screen.getAllByRole("radio")).toHaveLength(4);
    expect(screen.queryByText(/Réclamation abusive/)).not.toBeInTheDocument();
  });

  async function fillAndSend(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole("radio", { name: "Autre" }));
    await user.type(screen.getByLabelText("Explique pourquoi tu signales"), "Une explication assez longue.");
    await user.click(screen.getByRole("button", { name: "Envoyer" }));
  }

  it("shows the limit message, without a number that may not apply", async () => {
    reportAction.mockResolvedValue({ error: "limit" });
    const user = await open({ loggedIn: true });
    await fillAndSend(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("La limite de signalements est atteinte pour le moment. Réessaie demain.");
  });

  it("shows the busy message", async () => {
    reportAction.mockResolvedValue({ error: "busy" });
    const user = await open({ loggedIn: true });
    await fillAndSend(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Le signalement n'a pas pu être envoyé. Réessaie dans un instant.");
  });

  it("shows the generic error when the action call fails", async () => {
    reportAction.mockRejectedValue(new Error("network"));
    const user = await open({ loggedIn: true });
    await fillAndSend(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Le signalement n'a pas pu être envoyé. Vérifie le formulaire.");
  });

  it("refreshes when the result arrives after closing, and reopens on a fresh form", async () => {
    refresh.mockClear();
    let resolve: (v: unknown) => void = () => {};
    reportAction.mockReturnValue(new Promise((r) => (resolve = r)));
    const user = await open({ loggedIn: true });
    await fillAndSend(user);
    await user.click(screen.getByRole("button", { name: "Fermer" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    resolve({ ok: true, hidden: true });
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    await user.click(screen.getByRole("button", { name: "Signaler" }));
    expect(screen.getByRole("radio", { name: "Autre" })).toBeInTheDocument();
    expect(screen.queryByText("Merci, nous allons examiner ce signalement.")).not.toBeInTheDocument();
  });
});
