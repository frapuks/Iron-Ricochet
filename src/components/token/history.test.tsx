import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../messages/fr.json";
import type { PassageView } from "@/lib/token-view-types";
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
    receiverStory: null,
    giverStory: null,
    originStory: null,
    ...over,
  };
}

const visible = (text: string) => ({ hidden: false as const, id: "s", text, language: "fr" as const, editedAt: null });

function renderHistory(p: PassageView) {
  return render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <History passages={[p]} code="4F7K-2QXM-H8TB" />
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
        receiverStory: { hidden: true },
        giverStory: { hidden: true },
      }),
    );
    expect(screen.getByText("Passage contesté")).toBeInTheDocument();
    expect(screen.getAllByText("Ce récit a été masqué par la modération.")).toHaveLength(1);
    expect(screen.queryByText(/Le mot de/)).not.toBeInTheDocument();
  });
});
