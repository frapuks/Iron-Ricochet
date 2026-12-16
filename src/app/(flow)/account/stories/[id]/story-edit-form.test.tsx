import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../../../../messages/fr.json";

const h = vi.hoisted(() => ({ push: vi.fn(), deleteStoryAction: vi.fn(), editStoryAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push, back: () => {} }) }));
vi.mock("./actions", () => ({ deleteStoryAction: h.deleteStoryAction, editStoryAction: h.editStoryAction }));
const { StoryEditForm } = await import("./story-edit-form");

function renderForm() {
  return render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <StoryEditForm storyId="s1" initialText="Mon récit" next="/j/4F7K-2QXM-H8TB" meta="meta" backLabel="Retour" hiddenNote={null} />
    </NextIntlClientProvider>,
  );
}

describe("StoryEditForm deletion", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("asks once more, deletes and goes back to the token", async () => {
    h.deleteStoryAction.mockResolvedValue({ ok: true });
    renderForm();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Supprimer ce récit" }));
    expect(screen.getByText("Supprimer ce récit ?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Oui, supprimer" }));
    expect(h.deleteStoryAction).toHaveBeenCalledWith("s1");
    expect(h.push).toHaveBeenCalledWith("/j/4F7K-2QXM-H8TB");
  });

  it("keeps the keyboard focus on the button that replaces the one pressed", async () => {
    renderForm();
    const user = userEvent.setup();
    expect(document.activeElement).toBe(document.body);
    await user.click(screen.getByRole("button", { name: "Supprimer ce récit" }));
    expect(screen.getByRole("button", { name: "Annuler" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.getByRole("button", { name: "Supprimer ce récit" })).toHaveFocus();
  });

  it("can be cancelled, and says when the deletion failed", async () => {
    h.deleteStoryAction.mockResolvedValue({ ok: false });
    renderForm();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Supprimer ce récit" }));
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    expect(h.deleteStoryAction).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Supprimer ce récit" }));
    await user.click(screen.getByRole("button", { name: "Oui, supprimer" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Le récit n’a pas pu être supprimé.");
    expect(h.push).not.toHaveBeenCalled();
  });
});
