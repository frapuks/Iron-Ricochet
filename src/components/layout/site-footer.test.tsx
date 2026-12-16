import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../messages/fr.json";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
import { SiteFooter } from "./site-footer";

function renderFooter(contactEmail: string | null) {
  return render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <SiteFooter contactEmail={contactEmail} />
    </NextIntlClientProvider>,
  );
}

describe("SiteFooter", () => {
  afterEach(cleanup);

  it("links the legal notice and the privacy policy, without Contact when no address is set", () => {
    renderFooter(null);
    expect(screen.getByText("Rien à gagner. Juste des bonnes actions.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Mentions légales" })).toHaveAttribute("href", "/legal");
    expect(screen.getByRole("link", { name: "Confidentialité" })).toHaveAttribute("href", "/privacy");
    expect(screen.queryByRole("link", { name: "Contact" })).toBeNull();
  });

  it("lets anyone change the language", () => {
    renderFooter(null);
    expect(screen.getByRole("group", { name: "Langue" })).toBeInTheDocument();
  });

  it("adds a mailto Contact link when an address is set", () => {
    renderFooter("bonjour@ricochet.test");
    expect(screen.getByRole("link", { name: "Contact" })).toHaveAttribute("href", "mailto:bonjour@ricochet.test");
  });
});
