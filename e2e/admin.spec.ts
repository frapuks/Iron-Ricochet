import { expect, test } from "@playwright/test";

const user = process.env.ADMIN_USER;
const password = process.env.ADMIN_PASSWORD;

test.describe("admin tokens", () => {
  test("is closed without credentials", async ({ request }) => {
    const response = await request.get("/admin/tokens");
    expect(response.status()).toBe(401);
  });

  test.describe("with credentials", () => {
    if (process.env.CI) {
      test.beforeAll(() => {
        if (!user || !password) throw new Error("ADMIN_USER and ADMIN_PASSWORD must be set in CI.");
      });
    } else {
      test.skip(!user || !password, "Set ADMIN_USER and ADMIN_PASSWORD to run the admin e2e test.");
    }
    test.use({ httpCredentials: { username: user ?? "", password: password ?? "" } });

    test("creates a batch and downloads its PDF", async ({ page }) => {
      const name = `E2E lot ${Date.now()}`;
      await page.goto("/admin/tokens");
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
});
