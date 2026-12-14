import { expect, test } from "@playwright/test";

test("home in French with the 5-entry nav", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Une bonne action, un jeton, et une chaîne qui voyage.");
  const nav = page.getByRole("navigation");
  await expect(nav.getByRole("link")).toHaveText(["Accueil", "Mes jetons", "Scanner", "Notifications", "Compte"]);
  await expect(nav.getByRole("link", { name: "Accueil" })).toHaveAttribute("aria-current", "page");
});

test("nav links reach each page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation").getByRole("link", { name: "Compte" }).click();
  await expect(page).toHaveURL("/login?next=%2Faccount");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bon retour parmi nous");
});

test("switching to English persists across pages", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "EN" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("One good deed, one token, and a chain that travels.");
  await page.goto("/tokens");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("My tokens");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("English browser gets English by default", async ({ browser }) => {
  const ctx = await browser.newContext({ locale: "en-GB" });
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(page.getByRole("navigation").getByRole("link").first()).toHaveText("Home");
  await ctx.close();
});

test("last content stays visible above the fixed nav", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await page.goto("/");
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  // The footer links are the last content of the home page.
  const lastLink = page.getByRole("link", { name: "Confidentialité" });
  const t = await lastLink.boundingBox();
  const n = await page.getByRole("navigation").boundingBox();
  expect(t!.y + t!.height).toBeLessThanOrEqual(n!.y);
});
