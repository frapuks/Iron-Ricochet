import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it } from "vitest";
import fr from "../../../messages/fr.json";
import { TokenHeader } from "./token-header";

afterEach(cleanup);

it("gives the plain variant an h1 naming the token", () => {
  render(
    <NextIntlClientProvider locale="fr" messages={fr}>
      <TokenHeader code="ABCD-EFGH-JKMN" variant="plain" />
    </NextIntlClientProvider>,
  );
  expect(screen.getByRole("heading", { level: 1, name: "Jeton ABCD-EFGH-JKMN" })).toBeInTheDocument();
});
