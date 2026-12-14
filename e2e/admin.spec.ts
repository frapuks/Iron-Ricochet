import { expect, test, type Page } from "@playwright/test";
import { E2E_ADMIN, E2E_USER } from "./fixtures/seed";

async function logIn(page: Page, account: { email: string; password: string }, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Me connecter" }).click();
}

test.describe("admin moderation shell", () => {
  test("sends a logged-out visitor to the login from the reports", async ({ page }) => {
    await page.goto("/admin/reports");
    await expect(page).toHaveURL("/login?next=%2Fadmin%2Freports");
  });

  test("hides the reports from a plain user", async ({ page }) => {
    await logIn(page, E2E_USER, "/tokens");
    await expect(page).toHaveURL("/tokens");
    const response = await page.goto("/admin/reports");
    expect(response?.status()).toBe(404);
  });

  test("lands an admin on the reports", async ({ page }) => {
    await logIn(page, E2E_ADMIN, "/admin");
    await expect(page).toHaveURL("/admin/reports");
    await expect(page.getByRole("link", { name: /^Signalements/ }).first()).toHaveAttribute("aria-current", "page");
  });
});

test.describe("admin tokens", () => {
  test("sends a logged-out visitor to the login", async ({ page }) => {
    await page.goto("/admin/tokens");
    await expect(page).toHaveURL("/login?next=%2Fadmin%2Freports");
  });

  test("hides the admin from a plain user", async ({ page }) => {
    await logIn(page, E2E_USER, "/tokens");
    await expect(page).toHaveURL("/tokens");
    const response = await page.goto("/admin/tokens");
    expect(response?.status()).toBe(404);
  });

  test("answers 404 to the PDF route when logged out", async ({ request }) => {
    const response = await request.get("/admin/batches/x/pdf");
    expect(response.status()).toBe(404);
  });

  test("creates a batch and downloads its PDF as an admin", async ({ page }) => {
    await logIn(page, E2E_ADMIN, "/admin/tokens");
    await expect(page).toHaveURL("/admin/tokens");
    const name = `E2E lot ${Date.now()}`;
    await page.getByLabel("Nom du lot").fill(name);
    await page.getByLabel("Nombre de jetons").fill("3");
    await page.getByRole("button", { name: "Créer le lot" }).click();
    await expect(page.getByRole("status")).toHaveText("Lot créé.");

    const row = page.getByRole("listitem").filter({ hasText: name });
    await expect(row).toBeVisible();
    await expect(row).toContainText("3 jetons");

    const href = await row.getByRole("link", { name: "Télécharger le PDF" }).getAttribute("href");
    expect(href).toMatch(/^\/admin\/batches\/.+\/pdf$/);
    const response = await page.request.get(href!);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/pdf");
    expect((await response.body()).subarray(0, 4).toString()).toBe("%PDF");
  });
});
