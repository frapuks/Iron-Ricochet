import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { hasMailTo, linkIn, waitForMail } from "./fixtures/mail";

// The tests share one account and depend on each other: they run in order.
test.describe.configure({ mode: "serial" });

const salt = randomBytes(4).toString("hex");
const email = `auth-${salt}@e2e.ricochet.test`;
const password = "premier-mot-de-passe";
const newPassword = "second-mot-de-passe";

const h1 = (page: Page) => page.getByRole("heading", { level: 1 });

async function logIn(page: Page, address: string, pwd: string) {
  await page.getByLabel("Email").fill(address);
  await page.getByLabel("Mot de passe", { exact: true }).fill(pwd);
  await page.getByRole("button", { name: "Me connecter" }).click();
}

let verifyLink = "";

test("signup shows what is missing, then lands on Mes jetons", async ({ page }) => {
  await page.goto("/login?mode=signup");
  const submit = page.getByRole("button", { name: "Créer mon compte" });
  await expect(submit).toBeDisabled();
  await expect(
    page.getByText(
      "Pour créer ton compte : choisis un pseudo, indique ton email, choisis un mot de passe d'au moins 8 caractères, confirme ton âge et accepte les conditions d'utilisation.",
    ),
  ).toBeVisible();
  await page.getByLabel("Pseudo").fill("Alice");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByLabel("J'ai 15 ans ou plus, ou l'accord d'un parent.").check();
  await page.getByLabel("J'accepte les conditions d'utilisation.").check();
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page).toHaveURL("/tokens");
  await expect(h1(page)).toHaveText("Mes jetons");
  await expect(page.getByText("Connecte-toi pour retrouver")).toHaveCount(0);
});

test("the verification link confirms once", async ({ page }) => {
  const mail = await waitForMail(email, "Confirme ton adresse email");
  verifyLink = linkIn(mail.text, "/verify-email");
  await page.goto(verifyLink);
  await expect(h1(page)).toHaveText("Ton adresse est confirmée.");
  await page.goto(verifyLink);
  await expect(h1(page)).toHaveText("Ce lien n'est plus valable.");
});

test("logging out leaves /account behind a login", async ({ page }) => {
  await page.goto("/login");
  await logIn(page, email, password);
  await expect(page).toHaveURL("/tokens");
  await page.goto("/account");
  await page.getByRole("button", { name: "Me déconnecter" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login/);
});

test("a wrong password is refused, the right one works with the email in capitals", async ({ page }) => {
  await page.goto("/login");
  await logIn(page, email, "pas-le-bon-mot-de-passe");
  await expect(page.getByText("Email ou mot de passe incorrect.")).toBeVisible();
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByLabel("Email").fill(email.toUpperCase());
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL("/tokens");
});

test("forgot password: link, new password, old one refused", async ({ page }) => {
  await page.goto("/login/forgot");
  await expect(page.getByRole("button", { name: "Recevoir un lien" })).toBeDisabled();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Recevoir un lien" }).click();
  await expect(page.getByText("Si un compte existe pour cette adresse, tu vas recevoir un lien valable 1 heure.")).toBeVisible();
  const mail = await waitForMail(email, "Ton lien pour changer de mot de passe");
  await page.goto(linkIn(mail.text, "/reset-password"));
  await expect(h1(page)).toHaveText("Nouveau mot de passe");
  await page.getByLabel("Nouveau mot de passe", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Changer le mot de passe" }).click();
  await expect(page).toHaveURL("/tokens");

  await page.goto("/account");
  await page.getByRole("button", { name: "Me déconnecter" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/login");
  await logIn(page, email, password);
  await expect(page.getByText("Email ou mot de passe incorrect.")).toBeVisible();
  await page.getByLabel("Mot de passe", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL("/tokens");
});

test("forgot password looks the same for an unknown address and sends nothing", async ({ page }) => {
  const nobody = `nobody-${salt}@e2e.ricochet.test`;
  await page.goto("/login/forgot");
  await page.getByLabel("Email").fill(nobody);
  await page.getByRole("button", { name: "Recevoir un lien" }).click();
  await expect(page.getByText("Si un compte existe pour cette adresse, tu vas recevoir un lien valable 1 heure.")).toBeVisible();
  await page.waitForTimeout(1000);
  expect(await hasMailTo(nobody)).toBe(false);
});

test("an unsafe next is ignored after login", async ({ page }) => {
  await page.goto("/login?next=//evil.com");
  await logIn(page, email, newPassword);
  await expect(page).toHaveURL("/tokens");
});
