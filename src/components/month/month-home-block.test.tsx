import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../messages/fr.json";
import type { MonthPassage, TokenOfTheMonthView } from "@/lib/month-view-types";
import { MonthHomeBlock } from "./month-home-block";

const shared = (id: string, name: string, date: string): MonthPassage => ({
  id, type: "GOOD_DEED", date, city: "Colmar", disputed: false,
  shared: { name, role: "RECEIVER", story: { id: `s${id}`, text: `Récit ${name}`, language: "fr", editedAt: null } },
});

function view(over: Partial<TokenOfTheMonthView> = {}): TokenOfTheMonthView {
  return {
    month: "2026-12",
    passages: [shared("1", "Camille", "2026-11-14"), shared("2", "Hugo", "2026-10-30"), shared("3", "Nadia", "2026-04-12")],
    points: [{ lat: 47.75, lng: 7.33, label: "Mulhouse" }, { lat: 48.57, lng: 7.75, label: "Strasbourg" }],
    goodDeeds: 6,
    cities: 2,
    startCity: "Mulhouse",
    currentCity: "Strasbourg",
    ...over,
  };
}

function renderBlock(v: TokenOfTheMonthView) {
  return render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <MonthHomeBlock view={v} />
    </NextIntlClientProvider>,
  );
}

describe("MonthHomeBlock", () => {
  afterEach(cleanup);

  it("titles the block with the route and the good deeds", () => {
    renderBlock(view());
    expect(screen.getByRole("heading", { level: 2, name: "De Mulhouse à Strasbourg, 6 bonnes actions" })).toBeInTheDocument();
  });

  it("uses the same-city wording", () => {
    renderBlock(view({ currentCity: "Mulhouse" }));
    expect(screen.getByRole("heading", { level: 2, name: "À Mulhouse, 6 bonnes actions" })).toBeInTheDocument();
  });

  it("shows only the two most recent shared quotes", () => {
    renderBlock(view());
    expect(screen.getByText("« Récit Camille »")).toBeInTheDocument();
    expect(screen.getByText("« Récit Hugo »")).toBeInTheDocument();
    expect(screen.queryByText("« Récit Nadia »")).not.toBeInTheDocument();
  });

  it("links to the full page and has no report button", () => {
    renderBlock(view());
    expect(screen.getByRole("link", { name: "Voir tout son voyage" })).toHaveAttribute("href", "/token-of-the-month");
    expect(screen.queryByText("Signaler")).not.toBeInTheDocument();
  });

  it("keeps the consented stories out of search snippets and caches", () => {
    const { container } = renderBlock(view());
    expect(container.firstElementChild).toHaveAttribute("data-nosnippet");
  });

  it("shows the month badge", () => {
    renderBlock(view());
    expect(screen.getByText(/Jeton du mois · décembre/i)).toBeInTheDocument();
  });
});
