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

it("defaults to type=button and lets props override it", () => {
  const { rerender } = render(<Button>Ok</Button>);
  expect(screen.getByRole("button", { name: "Ok" })).toHaveAttribute("type", "button");
  rerender(<Button type="submit">Ok</Button>);
  expect(screen.getByRole("button", { name: "Ok" })).toHaveAttribute("type", "submit");
});

it("does not force a type on asChild", () => {
  render(<Button asChild><a href="/x">Go</a></Button>);
  expect(screen.getByRole("link", { name: "Go" })).not.toHaveAttribute("type");
});
