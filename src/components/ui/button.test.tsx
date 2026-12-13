import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Button } from "./button";

it("primary button is a pill with the brand color", () => {
  render(<Button>Envoyer</Button>);
  const b = screen.getByRole("button", { name: "Envoyer" });
  expect(b).toHaveClass("rounded-full", "bg-primary", "text-white");
});

it("disabled button uses the readable disabled colors, not opacity", () => {
  render(<Button disabled>Enregistrer</Button>);
  const b = screen.getByRole("button", { name: "Enregistrer" });
  expect(b).toBeDisabled();
  expect(b.className).toMatch(/disabled:bg-\[#E2D8D3\]/);
  expect(b.className).toMatch(/disabled:text-ink-muted/);
  expect(b.className).not.toMatch(/disabled:opacity/);
});
