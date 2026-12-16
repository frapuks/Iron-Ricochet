import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { linkIn, waitForMail } from "./fixtures/mail";

test.describe.configure({ mode: "serial" });

const salt = randomBytes(4).toString("hex");
const email = `acct-${salt}@e2e.ricochet.test`;
const newEmail = `acct-new-${salt}@e2e.ricochet.test`;
const password = "premier-mot-de-passe";
const newPassword = "second-mot-de-passe";

const h1 = (page: Page) => page.getByRole("heading", { level: 1 });

test("Mon compte shows the masked email, saves the pseudonym and offers the export", async ({ page }) => {
  await page.goto("/login?mode=signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByLabel("J'ai 15 ans ou plus, ou l'accord d'un parent.").check();
  await page.getByLabel("J'accepte les conditions d'utilisation.").check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page).toHaveURL("/tokens");

  await page.goto("/account");
  await expect(h1(page)).toHaveText("Mon compte");
  await expect(page.getByText(`a***@${email.split("@")[1]}`)).toBeVisible();
  await expect(page.getByText(email)).toHaveCount(0);
  await expect(page.getByText("Adresse non confirmée.")).toBeVisible();

  // The first word of the email, with a capital letter: « acct-… » gives « Acct ».
  await expect(page.getByLabel("Pseudo")).toHaveValue("Acct");
  await expect(page.getByRole("button", { name: "Enregistrer" })).toHaveCount(0);
  await page.getByLabel("Pseudo").fill("Alice B");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Pseudo enregistré.")).toBeVisible();

  const response = await page.request.get("/api/account/export");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-disposition"]).toMatch(/attachment; filename="ricochet-mes-donnees-/);
  const body = await response.text();
  expect(body).toContain(email);
  expect(body).not.toContain("scrypt$");
});

test("changing the email goes through a link sent to the new address", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL("/tokens");
  await page.goto("/account/email");
  const submit = page.getByRole("button", { name: "Recevoir un lien de confirmation" });
  await expect(submit).toBeDisabled();
  await expect(page.getByText("Pour continuer : indique ton nouvel email et indique ton mot de passe actuel.")).toBeVisible();
  await page.getByLabel("Nouvel email").fill(newEmail);
  await page.getByLabel("Mot de passe actuel").fill("pas-le-bon-mot-de-passe");
  await submit.click();
  await expect(page.getByText("Mot de passe incorrect.")).toBeVisible();
  await page.getByLabel("Mot de passe actuel").fill(password);
  await submit.click();
  await expect(page.getByText(`On t'a envoyé un lien à ${newEmail}.`)).toBeVisible();

  const mail = await waitForMail(newEmail, "Confirme ta nouvelle adresse email");
  const link = linkIn(mail.text, "/confirm-email");
  await page.goto(link);
  await expect(h1(page)).toHaveText("Ton adresse email a été changée.");
  await page.goto(link);
  await expect(h1(page)).toHaveText("Ce lien n'est plus valable.");
  await page.goto("/account");
  await expect(page.getByText("Adresse non confirmée.")).toHaveCount(0);
});

test("changing the password lands on Mon compte with a status", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(newEmail);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL("/tokens");
  await page.goto("/account/password");
  await page.getByLabel("Mot de passe actuel").fill(password);
  await page.getByLabel("Nouveau mot de passe").fill(newPassword);
  await page.getByRole("button", { name: "Changer le mot de passe" }).click();
  await expect(page).toHaveURL("/account?saved=password");
  await expect(page.getByText("Mot de passe changé.")).toBeVisible();
});

test("deleting the account asks for a choice and the password, then ends the session", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(newEmail);
  await page.getByLabel("Mot de passe", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL("/tokens");
  await page.goto("/account");

  const toggle = page.getByRole("button", { name: "Supprimer mon compte" });
  await expect(toggle).toBeHidden();
  await page.getByText("Plus d'options").click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Que deviennent tes récits ?")).toBeVisible();

  const submit = page.getByRole("button", { name: "Supprimer définitivement mon compte" });
  await expect(submit).toBeDisabled();
  await expect(page.getByText("Pour supprimer ton compte : choisis ce que deviennent tes récits et indique ton mot de passe.")).toBeVisible();
  await page.getByRole("button", { name: "Les garder sans mon nom" }).click();
  await expect(page.getByText("Tes récits resteront, au nom d'« Un détenteur anonyme ».")).toBeVisible();
  await page.getByLabel("Ton mot de passe").fill("pas-le-bon-mot-de-passe");
  await submit.click();
  await expect(page.getByText("Mot de passe incorrect.")).toBeVisible();
  await page.getByLabel("Ton mot de passe").fill(newPassword);
  await submit.click();
  await expect(page).toHaveURL("/");

  await page.goto("/account");
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/login");
  await page.getByLabel("Email").fill(newEmail);
  await page.getByLabel("Mot de passe", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).not.toHaveURL("/tokens");
});
