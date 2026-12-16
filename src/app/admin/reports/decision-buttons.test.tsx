import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import fr from "../../../../messages/fr.json";

const decideReportAction = vi.fn();
const push = vi.fn();
const refresh = vi.fn();
vi.mock("./actions", () => ({ decideReportAction: (...a: unknown[]) => decideReportAction(...a) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));

import { DecisionButtons } from "./decision-buttons";

const ALL = { REJECT: true, HIDE: true, DELETE: true, MARK_DISPUTED: true, REPLACE_PSEUDONYM: true, DELETE_ACCOUNT: true };

function setup(available = ALL) {
  render(
    <NextIntlClientProvider locale="fr" messages={fr}>
      <DecisionButtons reportKey="STORY.s1" available={available} />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

// The desktop group (all 6) and the mobile groups are both in the DOM (CSS hides one): use the first match.
const first = (name: string) => screen.getAllByRole("button", { name })[0];

describe("DecisionButtons", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("disables the buttons that are not available", () => {
    setup({ ...ALL, HIDE: false, DELETE_ACCOUNT: false });
    for (const b of screen.getAllByRole("button", { name: "Masquer" })) expect((b as HTMLButtonElement).disabled).toBe(true);
    for (const b of screen.getAllByRole("button", { name: "Supprimer le compte" })) {
      expect((b as HTMLButtonElement).disabled).toBe(true);
    }
    expect((first("Rejeter") as HTMLButtonElement).disabled).toBe(false);
  });

  it("asks for a confirmation before deleting, then sends the note", async () => {
    decideReportAction.mockResolvedValue({ ok: true, next: "STORY.s2" });
    const user = setup();
    await user.click(first("Supprimer"));
    expect(decideReportAction).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Confirmer\u00a0: Supprimer" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Annuler" })).toBeTruthy();
    await user.type(screen.getByLabelText("Note pour le journal (facultatif)"), "  contenu haineux ");
    await user.click(screen.getByRole("button", { name: "Confirmer\u00a0: Supprimer" }));
    await waitFor(() => expect(decideReportAction).toHaveBeenCalledWith("STORY.s1", "DELETE", "contenu haineux"));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/reports?item=STORY.s2"));
    expect(refresh).toHaveBeenCalled();
  });

  it("cancels the confirmation without calling the action", async () => {
    const user = setup();
    await user.click(first("Supprimer le compte"));
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.queryByRole("button", { name: /Confirmer/ })).toBeNull();
    expect(decideReportAction).not.toHaveBeenCalled();
  });

  it("disables every button while the action is pending", async () => {
    let resolve!: (v: unknown) => void;
    decideReportAction.mockReturnValue(new Promise((r) => (resolve = r)));
    const user = setup();
    await user.click(first("Rejeter"));
    await waitFor(() => {
      for (const b of screen.getAllByRole("button")) expect((b as HTMLButtonElement).disabled).toBe(true);
    });
    resolve({ ok: true, next: null });
    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/reports"));
  });

  it("shows an alert when the report was already handled", async () => {
    decideReportAction.mockResolvedValue({ error: "alreadyHandled" });
    const user = setup();
    await user.click(first("Masquer"));
    expect((await screen.findByRole("alert")).textContent).toBe("Ce signalement a déjà été traité.");
    expect(push).not.toHaveBeenCalled();
  });
});
