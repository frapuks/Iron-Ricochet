import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { SubmitHint } from "./submit-hint";

it("renders the missing-field sentence", () => {
  render(<SubmitHint>Écris au moins 3 caractères.</SubmitHint>);
  expect(screen.getByText("Écris au moins 3 caractères.")).toBeInTheDocument();
});

it("keeps an empty live region mounted when nothing is missing", () => {
  const { container } = render(<SubmitHint />);
  const live = container.querySelector("[aria-live=polite]");
  expect(live).toBeInTheDocument();
  expect(live).toHaveTextContent("");
});
