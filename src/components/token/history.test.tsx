import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../messages/fr.json";
import type { PassageView } from "@/lib/token-view-types";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
import { History } from "./history";

function passage(over: Partial<PassageView> = {}): PassageView {
  return {
    id: "p1",
    type: "GOOD_DEED",
    date: "2026-03-10",
    locationLabel: "Lyon",
    lat: 0,
    lng: 0,
    receiverName: "Alice",
    giverName: null,
    disputed: false,
    giverVersionClosed: false,
    receiverStory: null,
    giverStory: null,
    originStory: null,
    ...over,
  };
}

const visible = (text: string) => ({ hidden: false as const, id: "s", text, language: "fr" as const, editedAt: null });

function renderHistory(p: PassageView, report?: { loggedIn: boolean }) {
  return render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <History passages={[p]} code="4F7K-2QXM-H8TB" report={report} />
    </NextIntlClientProvider>,
  );
}

describe("History names", () => {
  afterEach(cleanup);

  it("shows « Pseudo masqué » for a masked receiver", () => {
    renderHistory(passage({ receiverName: { masked: true } }));
    expect(screen.getByText("Pseudo masqué")).toBeInTheDocument();
  });

  it("names a masked giver in the giver note", () => {
    renderHistory(
      passage({ giverName: { masked: true }, receiverStory: visible("Merci"), giverStory: visible("De rien") }),
    );
    expect(screen.getByText("Le mot de Pseudo masqué, qui a donné le jeton")).toBeInTheDocument();
  });

  it("names a masked receiver in the add-version hint", () => {
    render(
      <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
        <History passages={[passage({ receiverName: { masked: true } })]} code="4F7K-2QXM-H8TB" givenPassageIds={["p1"]} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByText("Tu as donné ce jeton à Pseudo masqué. Raconte ce moment de ton côté.")).toBeInTheDocument();
  });

  it("still shows an anonymous holder", () => {
    renderHistory(passage({ receiverName: null }));
    expect(screen.getByText("Un détenteur anonyme")).toBeInTheDocument();
  });

  it("shows a disputed passage with one hidden line and no giver box", () => {
    renderHistory(
      passage({
        disputed: true,
        giverName: "Bob",
        receiverStory: { hidden: true, id: "h" },
        giverStory: { hidden: true, id: "h" },
      }),
    );
    expect(screen.getByText("Passage contesté")).toBeInTheDocument();
    expect(screen.getAllByText("Ce récit a été masqué par la modération.")).toHaveLength(1);
    expect(screen.queryByText(/Le mot de/)).not.toBeInTheDocument();
  });

  it("offers « Signaler » on a visible receiver story and a visible giver story", () => {
    renderHistory(passage({ giverName: "Bob", receiverStory: visible("Merci"), giverStory: visible("De rien") }), { loggedIn: false });
    expect(screen.getAllByRole("button", { name: "Signaler" })).toHaveLength(2);
  });

  it("offers no « Signaler » without the report prop", () => {
    renderHistory(passage({ receiverStory: visible("Merci") }));
    expect(screen.queryByRole("button", { name: "Signaler" })).not.toBeInTheDocument();
  });

  it("offers no « Signaler » on a hidden story", () => {
    renderHistory(passage({ receiverStory: { hidden: true, id: "h" } }), { loggedIn: false });
    expect(screen.queryByRole("button", { name: "Signaler" })).not.toBeInTheDocument();
  });

  it("offers no « Signaler » on a disputed passage", () => {
    renderHistory(passage({ disputed: true, receiverStory: { hidden: true, id: "h" }, giverStory: { hidden: true, id: "h" } }), { loggedIn: false });
    expect(screen.queryByRole("button", { name: "Signaler" })).not.toBeInTheDocument();
  });
});

describe("History folding", () => {
  afterEach(cleanup);
  const journey = [
    passage({ id: "p4", receiverName: "Dora", receiverStory: visible("Dernier récit") }),
    passage({ id: "p3", receiverName: "Chloé", receiverStory: visible("Récit plié") }),
    passage({ id: "p2", receiverName: "Bruno", receiverStory: visible("Mon récit") }),
    passage({ id: "p1", receiverName: "Alma", receiverStory: visible("Autre récit plié") }),
    passage({ id: "o", type: "ORIGIN", receiverName: "Zoé", originStory: visible("Récit de départ") }),
  ];

  it("shows the latest, mine and the origin, and unfolds the rest on demand", async () => {
    render(
      <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
        <History passages={journey} code="4F7K-2QXM-H8TB" receivedPassageIds={["p2"]} />
      </NextIntlClientProvider>,
    );
    for (const text of ["Dernier récit", "Mon récit", "Récit de départ"]) expect(screen.getByText(`« ${text} »`)).toBeInTheDocument();
    expect(screen.queryByText("« Récit plié »")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Voir 1 autre passage" })).toHaveLength(2);

    const user = userEvent.setup();
    await user.click(screen.getAllByRole("button", { name: "Voir 1 autre passage" })[1]);
    expect(screen.getByText("« Autre récit plié »")).toBeInTheDocument();
    expect(screen.getByText("« Autre récit plié »").closest("[tabindex='-1']")).toHaveFocus();
    // Only the gap whose button was used unfolds.
    expect(screen.queryByText("« Récit plié »")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Voir 1 autre passage" })).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Voir 1 autre passage" }));
    expect(screen.getByText("« Récit plié »")).toBeInTheDocument();
    expect(screen.getByText("« Récit plié »").closest("[tabindex='-1']")).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Réduire le voyage" }));
    expect(screen.queryByText("« Récit plié »")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Voir 1 autre passage" })[0]).toHaveFocus();
  });
});

describe("History, what the viewer can act on", () => {
  afterEach(cleanup);
  const wrap = (ui: React.ReactNode) =>
    render(
      <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
        {ui}
      </NextIntlClientProvider>,
    );

  it("keeps « Modifier mon récit » on an own story hidden by moderation", () => {
    wrap(<History passages={[passage({ receiverStory: { hidden: true, id: "mine" } })]} code="4F7K-2QXM-H8TB" editableStoryIds={["mine"]} />);
    expect(screen.getByRole("link", { name: "Modifier mon récit" })).toHaveAttribute("href", "/account/stories/mine?next=/j/4F7K-2QXM-H8TB");
  });

  it("keeps « Modifier mon récit » on an own story of a disputed passage", () => {
    wrap(
      <History
        passages={[passage({ disputed: true, receiverStory: { hidden: true, id: "mine" } })]}
        code="4F7K-2QXM-H8TB"
        editableStoryIds={["mine"]}
      />,
    );
    expect(screen.getByText("Passage contesté")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Modifier mon récit" })).toBeInTheDocument();
  });

  it("keeps a passage the viewer gave unfolded once their version is written, even without an account", () => {
    const journey = [
      passage({ id: "p3", receiverName: "Dora", receiverStory: visible("Dernier") }),
      passage({ id: "p2", receiverName: "Bruno", receiverStory: visible("Merci"), giverStory: visible("Avec plaisir") }),
      passage({ id: "p1", receiverName: "Alma", receiverStory: visible("Plié") }),
      passage({ id: "o", type: "ORIGIN", receiverName: "Zoé", originStory: visible("Départ") }),
    ];
    wrap(<History passages={journey} code="4F7K-2QXM-H8TB" givenPassageIds={["p2"]} />);
    expect(screen.getByText("« Avec plaisir »")).toBeInTheDocument();
    expect(screen.queryByText("« Plié »")).toBeNull();
  });

  it("does not fold the passage where the viewer can add a version, nor the one with an own story", () => {
    const journey = [
      passage({ id: "p4", receiverName: "Dora", receiverStory: visible("Dernier") }),
      passage({ id: "p3", receiverName: "Chloé", receiverStory: { ...visible("Mon mot"), id: "s3" } }),
      passage({ id: "p2", receiverName: "Bruno", receiverStory: visible("Donné") }),
      passage({ id: "p1", receiverName: "Alma", receiverStory: visible("Plié") }),
      passage({ id: "o", type: "ORIGIN", receiverName: "Zoé", originStory: visible("Départ") }),
    ];
    wrap(<History passages={journey} code="4F7K-2QXM-H8TB" givenPassageIds={["p2"]} editableStoryIds={["s3"]} />);
    expect(screen.getByRole("link", { name: "Ajouter ma version" })).toBeInTheDocument();
    expect(screen.getByText("« Mon mot »")).toBeInTheDocument();
    expect(screen.queryByText("« Plié »")).toBeNull();
    expect(screen.getByRole("button", { name: "Voir 1 autre passage" })).toBeInTheDocument();
  });
});
