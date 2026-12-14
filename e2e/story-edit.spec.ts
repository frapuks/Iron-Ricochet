import { expect, test } from "@playwright/test";
import { E2E_USER, EDIT_CODE, EDIT_TEXT } from "./fixtures/seed";

const NEW_TEXT = "Une passante m'a rendu mon sac, j'en suis encore touché.";

test("an author edits her story from the token page and sees « modifié le »", async ({ page }) => {
  // Logged out, the edit page asks for a login first.
  await page.goto(`/account/stories/unknown?next=/j/${EDIT_CODE}`);
  await expect(page).toHaveURL(/\/login/);

  await page.goto(`/login?next=${encodeURIComponent(`/j/${EDIT_CODE}`)}`);
  await page.getByLabel("Email").fill(E2E_USER.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(E2E_USER.password);
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL(new RegExp(`/j/${EDIT_CODE}$`));
  await expect(page.getByText("modifié le")).toHaveCount(0);

  await page.getByRole("link", { name: "Modifier mon récit" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Modifier mon récit");
  await expect(page.getByText(`Colmar · ${EDIT_CODE}`)).toBeVisible();
  const field = page.getByRole("textbox");
  await expect(field).toHaveValue(EDIT_TEXT);

  await field.fill("ab");
  await expect(page.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
  await expect(page.getByText("Pour enregistrer : écris au moins 3 caractères.")).toBeVisible();
  await field.fill(NEW_TEXT);
  await page.getByRole("button", { name: "Enregistrer" }).click();

  await expect(page).toHaveURL(new RegExp(`/j/${EDIT_CODE}$`));
  await expect(page.getByText(NEW_TEXT)).toBeVisible();
  await expect(page.getByText(/^modifié le /)).toBeVisible();
});
