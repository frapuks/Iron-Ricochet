import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { E2E_ADMIN, E2E_USER, NEW_CODE, VOYAGE_CODE } from "./fixtures/seed";

const axe = (page: Page) => new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]);

async function expectNoViolations(page: Page) {
  const r = await axe(page).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

type Target = { path: string; h1?: string; heading?: string; map?: boolean };

async function scan(page: Page, { path, h1, heading, map = false }: Target) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  if (h1) await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
  if (heading) await expect(page.getByRole("heading", { name: heading })).toBeVisible();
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

test("the axe setup does fail on a real violation", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.body.insertAdjacentHTML("beforeend", '<img src="x.png"><a href="#"></a>'));
  const r = await axe(page).analyze();
  expect(r.violations.map((v) => v.id)).toEqual(expect.arrayContaining(["image-alt", "link-name"]));
});

test.describe("logged out", () => {
  const targets: Target[] = [
    { path: "/", h1: "Une bonne action, un jeton, et une chaîne qui voyage." },
    { path: "/scan", h1: "Scanner un jeton" },
    { path: "/tokens", h1: "Mes jetons" },
    { path: "/notifications", h1: "Notifications" },
    { path: "/login", h1: "Bon retour parmi nous" },
    { path: "/login?mode=signup", h1: "Rejoins la chaîne" },
    { path: "/legal", h1: "Mentions légales" },
    { path: "/privacy", h1: "Politique de confidentialité" },
    { path: "/terms", h1: "Conditions générales d’utilisation" },
    { path: `/j/${NEW_CODE}/claim?scan=1`, h1: "Tu lances la chaîne !" },
    { path: "/token-of-the-month", h1: "De Mulhouse à Strasbourg", map: true },
    { path: `/j/${VOYAGE_CODE}`, h1: `Jeton ${VOYAGE_CODE}` },
    { path: `/j/${VOYAGE_CODE}?scan=1`, h1: "Un jeton en voyage", map: true },
    { path: `/j/${NEW_CODE}?scan=1`, h1: "Ce jeton n'a pas encore voyagé" },
  ];
  for (const target of targets) {
    test(`no violations on ${target.path}`, async ({ page }) => scan(page, target));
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
  for (const [path, h1] of [["/account", "Mon compte"], ["/tokens", "Mes jetons"], ["/notifications", "Notifications"]]) {
    test(`no violations on ${path} as a user`, async ({ page }) => {
      await logIn(page, E2E_USER);
      await scan(page, { path, h1 });
    });
  }
  // The admin pages have no h1: a stable heading proves the page rendered.
  for (const [path, heading] of [["/admin/reports", "Signalements"], ["/admin/tokens", "Lots"]]) {
    test(`no violations on ${path} as an admin`, async ({ page }) => {
      await logIn(page, E2E_ADMIN);
      await scan(page, { path, heading });
    });
  }
});

test("the home page does not load OpenStreetMap tiles", async ({ page }) => {
  const urls: string[] = [];
  page.on("request", (req) => urls.push(req.url()));
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("link", { name: "Voir tout son voyage" })).toBeVisible();
  expect(urls.filter((u) => u.includes("tile.openstreetmap.org"))).toEqual([]);
});
