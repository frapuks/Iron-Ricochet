import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import fr from "../../../../../../messages/fr.json";
import type { PlaceValue } from "@/lib/place-picker-state";
import { ClaimFlow } from "./claim-flow";

/** Testing Library folds the label's non-breaking spaces into plain ones: match it the same way. */
const label = (text: string) => text.replace(/\u00a0/g, " ");

const claimAction = vi.hoisted(() => vi.fn());
vi.mock("./actions", () => ({ claimAction }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/place-picker/place-picker-lazy", () => ({
  PlacePickerLazy: ({ onChange }: { onChange: (v: PlaceValue | null) => void }) => (
    <button
      type="button"
      onClick={() => onChange({ precision: "EXACT", lat: 48.58, lng: 7.75, locationLabel: "Strasbourg" })}
    >
      stub-pick-place
    </button>
  ),
}));

afterEach(cleanup);

async function toStep2(minDate: string | null = null) {
  render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <ClaimFlow code="4F7K-2QXM-H8TB" mode="passage" today="2026-12-14" minDate={minDate} knownPseudonym="Alice" accountPseudonym={null} />
    </NextIntlClientProvider>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: fr.claim.continue }));
  return user;
}

describe("ClaimFlow step 2", () => {
  it("shows no date error for an empty date, only the hint", async () => {
    await toStep2();
    fireEvent.change(screen.getByLabelText(label(fr.claim.when)), { target: { value: "" } });
    expect(await screen.findByText(/choisis une date/)).toBeInTheDocument();
    expect(screen.queryByText(fr.claim.errors.dateInvalid)).toBeNull();
  });

  it("keeps submit disabled while the hint says something is missing", async () => {
    const user = await toStep2("2026-12-10");
    await user.type(screen.getByLabelText(label(fr.claim.questionPassage)), "Merci pour tout");
    await user.click(screen.getByRole("button", { name: "stub-pick-place" }));
    await user.click(screen.getByLabelText(label(fr.claim.age)));
    const submit = screen.getByRole("button", { name: fr.claim.submit });
    expect(submit).toBeEnabled();
    // Well-formed (schema-valid) but before the previous passage.
    fireEvent.change(screen.getByLabelText(label(fr.claim.when)), { target: { value: "2026-12-01" } });
    expect(await screen.findByText(/choisis une date/)).toBeInTheDocument();
    expect(submit).toBeDisabled();
  });

  it("does not ask a logged-in account for its age: it was confirmed at signup", async () => {
    render(
      <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
        <ClaimFlow code="4F7K-2QXM-H8TB" mode="passage" today="2026-12-14" minDate={null} knownPseudonym={null} accountPseudonym="Alice" />
      </NextIntlClientProvider>,
    );
    const user = userEvent.setup();
    expect(screen.queryByLabelText(label(fr.claim.age))).toBeNull();
    // The account's pseudonym cannot be changed here: no « · changer » and no lone dot.
    expect(screen.getByText(/Tu publies en tant que/).textContent).toBe("Tu publies en tant que Alice");
    await user.type(screen.getByLabelText(label(fr.claim.questionPassage)), "Merci pour tout");
    await user.click(screen.getByRole("button", { name: "stub-pick-place" }));
    expect(screen.getByRole("button", { name: fr.claim.submit })).toBeEnabled();
  });

  it("sends an account whose session ended back to the pseudonym step, empty", async () => {
    claimAction.mockResolvedValue({ error: "ageRequired" });
    render(
      <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
        <ClaimFlow code="4F7K-2QXM-H8TB" mode="passage" today="2026-12-14" minDate={null} knownPseudonym={null} accountPseudonym="Pseudo masqué" />
      </NextIntlClientProvider>,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(label(fr.claim.questionPassage)), "Merci pour tout");
    await user.click(screen.getByRole("button", { name: "stub-pick-place" }));
    await user.click(screen.getByRole("button", { name: fr.claim.submit }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Ta session a pris fin");
    expect(screen.getByLabelText(label(fr.claim.pseudonymLabel))).toHaveValue("");
  });
});
