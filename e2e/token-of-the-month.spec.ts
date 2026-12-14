import { expect, test } from "@playwright/test";
import { HIDDEN_TEXT, MONTH_CODE } from "./fixtures/seed";

test("the home block shows the token of the month without its code", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "De Mulhouse à Strasbourg, 6 bonnes actions" })).toBeVisible();
  await expect(page.getByText("Mon pneu a crevé", { exact: false })).toBeVisible();
  await expect(page.getByText("Quelqu'un a payé mon café", { exact: false })).toBeVisible();
  await expect(page.getByText("Hugo")).toBeHidden();
  expect(await page.content()).not.toContain(MONTH_CODE);
  await page.getByRole("link", { name: "Voir tout son voyage" }).click();
  await expect(page).toHaveURL(/\/token-of-the-month$/);
});

test("the page shows consented stories only, and never the code", async ({ page }) => {
  await page.goto("/token-of-the-month");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("De Mulhouse à Strasbourg");
  await expect(page.getByText("6 bonnes actions · 4 villes")).toBeVisible();
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await expect(page.getByText("Une chaîne lancée à Mulhouse")).toBeHidden();
  await expect(page.getByText("Je lance cette chaîne pour remercier", { exact: false })).toBeVisible();
  await expect(page.getByText("Une bonne action à Strasbourg")).toBeVisible();
  const html = await page.content();
  expect(html).not.toContain(MONTH_CODE);
  expect(html).not.toContain(HIDDEN_TEXT);
  expect(html).not.toContain("Un voisin m'a prêté");
});
