import { expect, test } from "@playwright/test";
import { VOYAGE_CODE } from "./fixtures/seed";

test("typing a messy code on the home page opens the token", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("J'ai reçu un jeton").fill("e2ea vyge 3333");
  await page.getByRole("button", { name: "Voir le jeton" }).click();
  await expect(page).toHaveURL(`/j/${VOYAGE_CODE}?scan=1`);
});

test("submit stays disabled until 12 characters are typed, even ones no code holds", async ({ page }) => {
  await page.goto("/");
  const field = page.getByLabel("J'ai reçu un jeton");
  const button = page.getByRole("button", { name: "Voir le jeton" });
  await field.fill("E2EA-VYGE-333");
  await expect(button).toBeDisabled();
  await expect(page.getByText("Saisis les 12 caractères de l'identifiant.")).toBeVisible();
  // « 0 » is never in a code: the search runs and finds nothing.
  await field.fill("E2EA-VYGE-3330");
  await expect(button).toBeEnabled();
  await button.click();
  await expect(page.locator("#home-code-error")).toHaveText("Aucun jeton ne porte cet identifiant.");
});

test("unknown code shows an error and keeps the typed value", async ({ page }) => {
  await page.goto("/");
  const field = page.getByLabel("J'ai reçu un jeton");
  await field.fill("ZZZZ-ZZZZ-ZZZZ");
  await page.getByRole("button", { name: "Voir le jeton" }).click();
  await expect(page.locator("#home-code-error")).toHaveText("Aucun jeton ne porte cet identifiant.");
  await expect(field).toHaveValue("ZZZZZZZZZZZZ");
});

test("the 10th unknown code blocks the device, even for a valid code", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/");
  const field = page.getByLabel("J'ai reçu un jeton");
  const button = page.getByRole("button", { name: "Voir le jeton" });
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZ";
  for (let i = 0; i < 10; i++) {
    await field.fill(`BKK${letters[i]}-2222-3333`);
    await button.click();
    if (i < 9) {
      await expect(page.locator("#home-code-error")).toHaveText("Aucun jeton ne porte cet identifiant.");
    }
  }
  await expect(page.locator("#home-code-error")).toHaveText(/Trop d'essais\. Réessaie à \d{2}:\d{2}\./);

  await field.fill(VOYAGE_CODE);
  await button.click();
  await expect(page.locator("#home-code-error")).toHaveText(/Trop d'essais/);
  await context.close();
});

test("the scanner page shows the entry form", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/scan");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Scanner un jeton");
  await expect(page.getByLabel("J'ai reçu un jeton")).toBeVisible();
  await expect(page.getByText("Pas d'accès à l'appareil photo. Saisis l'identifiant à la place.")).toBeVisible();
  expect(errors).toEqual([]);
});
