import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../messages/fr.json";
import type { MonthPassage } from "@/lib/month-view-types";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
import { MonthHistory } from "./month-history";

function p(over: Partial<MonthPassage> & { id: string }): MonthPassage {
  return { type: "GOOD_DEED", date: "2026-03-12", city: "Colmar", disputed: false, shared: null, ...over };
}
const story = (text: string) => ({ id: `s-${text}`, text, language: "fr" as const, editedAt: null });

function renderHistory(passages: MonthPassage[]) {
  return render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <MonthHistory passages={passages} loggedIn={false} />
    </NextIntlClientProvider>,
  );
}

// Newest first, origin last: the latest and the origin shown, the 5 in between folded.
const passages = [
  p({ id: "1", date: "2026-11-14", city: "Strasbourg", shared: { name: "Camille", role: "RECEIVER", story: story("Mon pneu a crevé") } }),
  p({ id: "2", date: "2026-10-30" }),
  p({ id: "3", date: "2026-09-18", disputed: true }),
  p({ id: "4", date: "2026-07-02", shared: { name: { masked: true }, role: "RECEIVER", story: story("Mon chat") } }),
  p({ id: "5", date: "2026-05-20" }),
  p({ id: "6", date: "2026-04-12" }),
  p({ id: "7", type: "ORIGIN", date: "2026-03-03", city: "Mulhouse" }),
];

describe("MonthHistory", () => {
  afterEach(cleanup);

  it("shows a shared card with its name, quote and report button", () => {
    renderHistory(passages);
    expect(screen.getByText("Camille")).toBeInTheDocument();
    expect(screen.getByText("« Mon pneu a crevé »")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Signaler" }).length).toBeGreaterThan(0);
  });

  it("shows a neutral card with city and date", () => {
    renderHistory([p({ id: "9" })]);
    expect(screen.getByText("Une bonne action à Colmar")).toBeInTheDocument();
    expect(screen.getByText("12 mars 2026")).toBeInTheDocument();
  });

  it("marks a disputed passage", async () => {
    renderHistory(passages);
    await userEvent.setup().click(screen.getByRole("button", { name: "Voir les 5 autres passages" }));
    expect(screen.getByText("Passage contesté")).toBeInTheDocument();
  });

  it("shows a non-shared origin as a started chain", () => {
    renderHistory(passages);
    expect(screen.getByText("Une chaîne lancée à Mulhouse")).toBeInTheDocument();
    expect(screen.getByText("Point de départ")).toBeInTheDocument();
  });

  it("folds the passages between the latest and the origin, as on a token page", async () => {
    renderHistory(passages);
    expect(screen.queryByText("Une bonne action à Colmar")).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Voir les 5 autres passages" }));
    expect(screen.getAllByText("Une bonne action à Colmar")).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Réduire le voyage" })).toBeInTheDocument();
  });

  it("draws the timeline rail", () => {
    const { container } = renderHistory(passages);
    expect(container.querySelector(".bg-line")).not.toBeNull();
  });

  it("shows « Pseudo masqué » for a masked shared name", () => {
    renderHistory([passages[3]]);
    expect(screen.getByText("Pseudo masqué")).toBeInTheDocument();
  });
});
