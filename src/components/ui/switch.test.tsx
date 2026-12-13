import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Switch } from "./switch";

it("toggles aria-checked on click", async () => {
  render(<Switch aria-label="Email" />);
  const s = screen.getByRole("switch", { name: "Email" });
  expect(s).toHaveAttribute("aria-checked", "false");
  await userEvent.click(s);
  expect(s).toHaveAttribute("aria-checked", "true");
});
