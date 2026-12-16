import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../messages/fr.json";
import type { MonthPassage, TokenOfTheMonthView } from "@/lib/month-view-types";
vi.mock("@/components/token/journey-map-lazy", () => ({
  JourneyMapLazy: ({ ariaLabel }: { ariaLabel: string }) => <div role="img" aria-label={ariaLabel} />,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
import { MonthHomeBlock } from "./month-home-block";

const shared = (id: string, name: string, date: string): MonthPassage => ({
  id, type: "GOOD_DEED", date, city: "Colmar", disputed: false,
  shared: { name, role: "RECEIVER", story: { id: `s${id}`, text: `Récit ${name}`, language: "fr", editedAt: null } },
});

function view(over: Partial<TokenOfTheMonthView> = {}): TokenOfTheMonthView {
  return {
    month: "2026-12",
    passages: [
      { ...shared("1", "Camille", "2026-11-14"), shared: null },
      shared("2", "Hugo", "2026-10-30"),
      shared("3", "Nadia", "2026-04-12"),
      { ...shared("o", "Julien", "2026-03-03"), type: "ORIGIN", shared: { name: "Julien", role: "ORIGIN", story: { id: "so", text: "Récit Julien", language: "fr", editedAt: null } } },
    ],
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

  it("shows the real map of the journey", () => {
    renderBlock(view());
    expect(screen.getByRole("img", { name: "Carte du voyage\u00a0: Mulhouse, Strasbourg" })).toBeInTheDocument();
  });

  it("shows the latest shared story and the starting point, nothing in between", () => {
    renderBlock(view());
    expect(screen.getByText("« Récit Hugo »")).toBeInTheDocument();
    expect(screen.getByText("« Récit Julien »")).toBeInTheDocument();
    expect(screen.getByText("Point de départ")).toBeInTheDocument();
    expect(screen.queryByText("« Récit Nadia »")).not.toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(2);
  });

  it("says how many steps lie between the latest story and the starting point", () => {
    renderBlock(view());
    expect(screen.getByText("1 autre passage")).toBeInTheDocument();
    cleanup();
    const v = view();
    // Newest first: a (shared), b, then the four of view(); only "a" and the origin are shown.
    renderBlock({ ...v, passages: [shared("a", "Ana", "2026-12-10"), shared("b", "Basile", "2026-12-01"), ...v.passages] });
    expect(screen.getByText("4 autres passages")).toBeInTheDocument();
  });

  it("says nothing when the latest story comes right after the starting point", () => {
    const v = view();
    renderBlock({ ...v, passages: v.passages.filter((p) => p.id === "2" || p.type === "ORIGIN") });
    expect(screen.queryByText(/autres? passages?$/)).not.toBeInTheDocument();
  });

  it("shows a starting point without consent as a neutral line", () => {
    const v = view();
    renderBlock({ ...v, passages: v.passages.map((p) => (p.type === "ORIGIN" ? { ...p, shared: null } : p)) });
    expect(screen.queryByText("« Récit Julien »")).not.toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(2);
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
