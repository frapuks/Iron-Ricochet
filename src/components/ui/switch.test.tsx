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

it("off track is dark enough and disabled uses explicit colours, not opacity", () => {
  render(<Switch aria-label="Push" disabled />);
  const s = screen.getByRole("switch", { name: "Push" });
  expect(s.className).not.toMatch(/opacity/);
  expect(s.firstElementChild!.className).toMatch(/bg-\[#857470\]/);
  expect(s.firstElementChild!.className).toMatch(/\[data-disabled\]>&\]:bg-\[#E2D8D3\]/);
});
