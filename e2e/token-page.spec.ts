import { expect, test } from "@playwright/test";

test("new token shows the new state", async ({ page }) => {
  await page.goto("/j/E2EA-NEUF-2222?scan=1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ce jeton n'a pas encore voyagé");
  await expect(page.getByText("JETON TOUT NEUF")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Comment ça marche ?" })).toBeVisible();
});

test("journey state shows summary, map, history and masked story", async ({ page }) => {
  await page.goto("/j/E2EA-VYGE-3333?scan=1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Un jeton en voyage");
  await expect(page.getByText("6 bonnes actions · 4 villes")).toBeVisible();
  await expect(page.getByText("Détenu par")).toBeVisible();
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await expect(page.getByText("Point de départ", { exact: true })).toBeVisible();
  // Only the latest passage and the starting point are shown at first.
  await expect(page.getByText("Ce récit a été masqué par la modération.")).toBeHidden();
  await expect(page.getByText("Un voisin m'a prêté son escabeau")).toBeHidden();

  await page.getByRole("button", { name: "Voir les 5 autres passages" }).click();
  await expect(page.getByText("Ce récit a été masqué par la modération.")).toBeVisible();
  await expect(page.getByText("Un voisin m'a prêté son escabeau")).toBeVisible();
  await expect(page.getByText("Quelqu'un a payé mon café")).toBeVisible();

  expect(await page.content()).not.toContain("SECRET-HIDDEN-TEXT");
});

test("non canonical code redirects and keeps the scan marker", async ({ page }) => {
  await page.goto("/j/e2ea-vyge3333?scan=1");
  await expect(page).toHaveURL("/j/E2EA-VYGE-3333?scan=1");
});

test("without the scan marker no journey is shown", async ({ page }) => {
  await page.goto("/j/E2EA-VYGE-3333");
  await expect(page.getByText("Scanne ce jeton pour voir son voyage.")).toBeVisible();
  await expect(page.getByText("Point de départ")).toHaveCount(0);
  await expect(page.getByText("Quelqu'un a payé mon café")).toHaveCount(0);
  expect(await page.content()).not.toContain("Mulhouse");
});

test("unknown token shows not found", async ({ page }) => {
  const response = await page.goto("/j/ZZZZ-ZZZZ-ZZZZ?scan=1");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Jeton introuvable");
});
