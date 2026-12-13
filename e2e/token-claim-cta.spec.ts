import { expect, test } from "@playwright/test";

test("scanned journey offers the claim button and the one-off banner", async ({ page }) => {
  await page.goto("/j/E2EA-VYGE-3333?scan=1");
  await expect(page.getByText("Sans réclamation, cette consultation est ponctuelle.")).toBeVisible();
  const cta = page.getByRole("link", { name: "Je viens de recevoir ce jeton" });
  await expect(cta.first()).toHaveAttribute("href", "/j/E2EA-VYGE-3333/claim?scan=1");
  await expect(page.getByRole("heading", { name: "Comment ça marche ?" })).toBeVisible();
});

test("new token offers to start the chain", async ({ page }) => {
  await page.goto("/j/E2EA-NEUF-2222?scan=1");
  await expect(page.getByRole("link", { name: "Lancer la chaîne" }).first()).toHaveAttribute(
    "href",
    "/j/E2EA-NEUF-2222/claim?scan=1",
  );
  await expect(page.getByText("Tu es la première personne à le tenir.")).toBeVisible();
});

test("unscanned visit has no claim button", async ({ page }) => {
  await page.goto("/j/E2EA-VYGE-3333");
  await expect(page.getByRole("link", { name: "Je viens de recevoir ce jeton" })).toHaveCount(0);
});
