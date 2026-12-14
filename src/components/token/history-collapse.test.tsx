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
