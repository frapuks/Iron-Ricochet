import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { E2E_ADMIN, E2E_USER, NEW_CODE, VOYAGE_CODE } from "./fixtures/seed";

async function expectNoViolations(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

async function scan(page: Page, path: string, { map = false } = {}) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  if (map) await expect(page.locator(".leaflet-container")).toBeVisible();
  await expectNoViolations(page);
}

async function logIn(page: Page, account: { email: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Me connecter" }).click();
  await page.waitForURL((url) => url.pathname !== "/login");
}

test.describe("logged out", () => {
  const pages = [
    "/", "/scan", "/tokens", "/notifications", "/login", "/login?mode=signup", "/legal", "/privacy", "/terms",
    `/j/${NEW_CODE}/claim?scan=1`,
  ];
  for (const path of pages) {
    test(`no violations on ${path}`, async ({ page }) => scan(page, path));
  }
  const mapPages = ["/token-of-the-month", `/j/${VOYAGE_CODE}`, `/j/${VOYAGE_CODE}?scan=1`, `/j/${NEW_CODE}?scan=1`];
  for (const path of mapPages) {
    test(`no violations on ${path}`, async ({ page }) => scan(page, path, { map: path.includes("scan=1") && path !== `/j/${NEW_CODE}?scan=1` || path === "/token-of-the-month" }));
  }

  test("no violations with the report sheet open", async ({ page }) => {
    await page.goto("/token-of-the-month");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Signaler" }).first().click();
    await expect(page.getByRole("dialog", { name: "Signaler ce contenu" })).toBeVisible();
    await expectNoViolations(page);
  });
});

test.describe("logged in", () => {
  for (const path of ["/account", "/tokens", "/notifications"]) {
    test(`no violations on ${path} as a user`, async ({ page }) => {
      await logIn(page, E2E_USER);
      await scan(page, path);
    });
  }
  for (const path of ["/admin/reports", "/admin/tokens"]) {
    test(`no violations on ${path} as an admin`, async ({ page }) => {
      await logIn(page, E2E_ADMIN);
      await scan(page, path);
    });
  }
});

test("the home page does not load OpenStreetMap tiles", async ({ page }) => {
  const urls: string[] = [];
  page.on("request", (req) => urls.push(req.url()));
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(urls.filter((u) => u.includes("tile.openstreetmap.org"))).toEqual([]);
});
