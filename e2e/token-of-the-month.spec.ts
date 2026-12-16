import { expect, test, type Page } from "@playwright/test";
import { HIDDEN_TEXT, MONTH_CODE } from "./fixtures/seed";

// Nothing private may reach a logged-out visitor: the code, the stories without consent and their authors,
// and Sara, who consented but whose story is hidden (her card is neutral).
const PRIVATE = [
  MONTH_CODE,
  "Hugo",
  "Léo",
  "Thomas",
  "Sara",
  "Une inconnue m'a aidé à porter mes courses",
  "Ma voisine a gardé mon chat",
  "Ça m’a pris dix minutes",
  "Ça m'a pris dix minutes",
  "Elle avait l'air tellement dépitée",
  "Un voisin m'a prêté",
  HIDDEN_TEXT,
];

async function expectNothingPrivate(page: Page) {
  const html = await page.content();
  for (const text of PRIVATE) expect(html, text).not.toContain(text);
}

test("the token of the month journey, from the home block to the report sheet", async ({ page }) => {
  // 1. The home block.
  await page.goto("/");
  await expect(page.getByText(/jeton du mois · /i)).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "De Mulhouse à Strasbourg, 6 bonnes actions" })).toBeVisible();
  // The map loads only once the visitor scrolls near it.
  await expect(page.locator(".leaflet-container")).toHaveCount(0);
  await page.getByText("Mon pneu a crevé", { exact: false }).scrollIntoViewIfNeeded();
  await expect(page.locator(".leaflet-container")).toBeVisible();
  // The latest shared story and the starting point only.
  await expect(page.getByText("Mon pneu a crevé", { exact: false })).toBeVisible();
  await expect(page.getByText("Je lance cette chaîne pour remercier", { exact: false })).toBeVisible();
  await expect(page.getByText("5 autres passages")).toBeVisible();
  await expect(page.getByText("Quelqu'un a payé mon café", { exact: false })).toBeHidden();
  await expectNothingPrivate(page);

  // 2. The footer leads to the legal pages.
  await page.getByRole("link", { name: "Mentions légales" }).click();
  await expect(page).toHaveURL(/\/legal$/);
  await expect(page.getByRole("heading", { level: 1, name: "Mentions légales" })).toBeVisible();
  await page.goto("/");
  await page.getByRole("link", { name: "Confidentialité" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.locator("main")).toContainText("ricochet_device");

  // 3. The public page.
  await page.goto("/");
  await page.getByRole("link", { name: "Voir tout son voyage" }).click();
  await expect(page).toHaveURL(/\/token-of-the-month$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("De Mulhouse à Strasbourg");
  await expect(page.getByText("6 bonnes actions · 4 villes")).toBeVisible();
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await expect(page.locator('[role="img"]').first()).toBeVisible();
  const camille = page.locator("article", { hasText: "Mon pneu a crevé" });
  await expect(camille).toBeVisible();
  await expect(camille.getByRole("button", { name: "Signaler" })).toBeVisible();
  await expect(page.getByText("Quelqu'un a payé mon café", { exact: false })).toBeHidden();
  await page.getByRole("button", { name: "Voir les 5 autres passages" }).click();
  await expect(page.getByText("Une bonne action à Strasbourg")).toBeVisible();
  await expect(page.getByText("30 oct. 2026")).toBeVisible();
  await expect(page.getByText("Quelqu'un a payé mon café", { exact: false })).toBeVisible();
  await expect(page.locator('div[tabindex="-1"]:focus')).toContainText("Une bonne action à Strasbourg");
  const origin = page.locator("article", { hasText: "Point de départ" });
  await expect(origin).toContainText("Je lance cette chaîne pour remercier");
  await expectNothingPrivate(page);

  // 4. The report sheet opens and closes.
  await camille.getByRole("button", { name: "Signaler" }).click();
  const dialog = page.getByRole("dialog", { name: "Signaler ce contenu" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("the token code stays private: its page shows only the scan prompt without scan", async ({ page }) => {
  await page.goto(`/j/${MONTH_CODE}`);
  await expect(page.getByText("Scanne ce jeton pour voir son voyage.")).toBeVisible();
  await expect(page.getByText("Je lance cette chaîne pour remercier", { exact: false })).toBeHidden();
  await expect(page.getByText("Mon pneu a crevé", { exact: false })).toBeHidden();
});
