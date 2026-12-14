import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { HistoryCollapse } from "./history-collapse";

afterEach(cleanup);

it("announces itself as collapsed", () => {
  render(<HistoryCollapse label="Voir tout">contenu</HistoryCollapse>);
  expect(screen.getByRole("button", { name: "Voir tout" })).toHaveAttribute("aria-expanded", "false");
});

it("moves focus to the revealed content when opened", async () => {
  render(<HistoryCollapse label="Voir tout">contenu</HistoryCollapse>);
  await userEvent.setup().click(screen.getByRole("button", { name: "Voir tout" }));
  expect(screen.queryByRole("button")).toBeNull();
  const content = screen.getByText("contenu");
  expect(content).toBeVisible();
  expect(document.activeElement).toBe(content);
});

it("draws the timeline rail by default and reveals the content as is", async () => {
  const { container } = render(<HistoryCollapse label="Voir tout">contenu</HistoryCollapse>);
  expect(container.querySelector(".bg-line")).not.toBeNull();
  await userEvent.setup().click(screen.getByRole("button", { name: "Voir tout" }));
  expect(screen.getByText("contenu")).not.toHaveClass("gap-3");
});

it("as a list of cards: no rail, and the revealed cards are spaced", async () => {
  const { container } = render(
    <HistoryCollapse label="Voir tout" layout="cards">
      <p>a</p>
      <p>b</p>
    </HistoryCollapse>,
  );
  expect(container.querySelector(".bg-line")).toBeNull();
  await userEvent.setup().click(screen.getByRole("button", { name: "Voir tout" }));
  const wrapper = screen.getByText("a").parentElement!;
  expect(wrapper).toHaveClass("flex", "flex-col", "gap-3");
  expect(document.activeElement).toBe(wrapper);
});
