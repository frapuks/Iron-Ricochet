import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { SearchForm } from "./search-form";

function setup(minLength?: number) {
  render(
    <SearchForm action="/x" name="q" label="Chercher" placeholder="p" submit="Go" hint="Il manque du texte." minLength={minLength} />,
  );
  return userEvent.setup();
}
const button = () => screen.getByRole("button", { name: "Go" }) as HTMLButtonElement;

describe("SearchForm", () => {
  beforeEach(cleanup);

  it("greys the button and says what is missing while empty", () => {
    setup();
    expect(button().disabled).toBe(true);
    expect(screen.getByText("Il manque du texte.")).toBeTruthy();
  });

  it("enables the button without hint once filled", async () => {
    const user = setup();
    await user.type(screen.getByLabelText("Chercher"), "abc");
    expect(button().disabled).toBe(false);
    expect(screen.queryByText("Il manque du texte.")).toBeNull();
  });

  it("keeps a one-character query incomplete when 2 are required", async () => {
    const user = setup(2);
    await user.type(screen.getByLabelText("Chercher"), "a ");
    expect(button().disabled).toBe(true);
    expect(screen.getByText("Il manque du texte.")).toBeTruthy();
    await user.type(screen.getByLabelText("Chercher"), "b");
    expect(button().disabled).toBe(false);
    expect(screen.queryByText("Il manque du texte.")).toBeNull();
  });
});
