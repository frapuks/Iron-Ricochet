import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../../messages/fr.json";

const updatePseudonymAction = vi.fn();
vi.mock("./actions", () => ({
  updatePseudonymAction: (...a: unknown[]) => updatePseudonymAction(...a),
  resendVerificationAction: vi.fn(),
}));
vi.mock("@/components/layout/language-switcher", () => ({ LanguageSwitcher: () => null }));

import { ProfileSection } from "./profile-section";

describe("ProfileSection pseudonym", () => {
  afterEach(cleanup);

  it("says to choose a different pseudonym when the masked one is typed again", async () => {
    updatePseudonymAction.mockResolvedValue({ error: "samePseudonym" });
    const user = userEvent.setup();
    render(
      <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
        <ProfileSection pseudonym="" masked maskedEmail="a***@x.fr" emailVerified passwordChanged={false} />
      </NextIntlClientProvider>,
    );
    await user.type(screen.getByLabelText("Pseudo"), "Vilain");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Choisis un pseudo différent.");
    expect(screen.getByText("Ton pseudo a été masqué par la modération. Choisis-en un nouveau.")).toBeInTheDocument();
  });
});
