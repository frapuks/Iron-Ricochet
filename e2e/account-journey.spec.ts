import { randomBytes } from "node:crypto";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { ACCOUNT_CODE, ATTACH_CODE } from "./fixtures/seed";

const STRASBOURG = { label: "Strasbourg", lat: 48.5734, lng: 7.7521 };
const COLMAR = { label: "Colmar", lat: 48.0794, lng: 7.3585 };
const PASSWORD = "mot-de-passe-du-parcours";
const STORY_A = "Un inconnu m'a aidé à porter mes courses.";
const STORY_A_EDITED = "Un inconnu m'a aidé à monter mes courses, j'y repense encore.";
const STORY_B = "Une voisine m'a prêté son parapluie sous la pluie.";
const STORY_A_AGAIN = "Une passante m'a tenu la porte les bras chargés.";
const salt = randomBytes(4).toString("hex");
const emailOf = (actor: string) => `${actor}-${salt}@e2e.ricochet.test`;

// One account, one token, several actors: the tests build on each other.
test.describe.configure({ mode: "serial" });

async function newActor(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:3000",
    viewport: { width: 390, height: 844 },
    locale: "fr-FR",
    permissions: ["geolocation"],
    geolocation: { latitude: STRASBOURG.lat, longitude: STRASBOURG.lng },
  });
  const page = await context.newPage();
  // Never reach the real Nominatim.
  await page.route("**/api/places/reverse**", (route) => route.fulfill({ json: STRASBOURG }));
  await page.route("**/api/places/search**", (route) => route.fulfill({ json: [COLMAR] }));
  return { context, page };
}

async function fillStory(page: Page, text: string, { loggedIn = false } = {}) {
  await page.getByLabel(/^(Pourquoi lances-tu cette chaîne|Qu'est-ce qui s'est passé)/).fill(text);
  const age = page.getByLabel("J'ai 15 ans ou plus, ou l'accord d'un parent.");
  // An account confirmed its age at signup: the box is only asked without one.
  if (loggedIn) await expect(age).toHaveCount(0);
  else await age.check();
}

async function save(page: Page) {
  const submit = page.getByRole("button", { name: "Enregistrer" });
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page.getByRole("heading", { name: "Merci ! Ce jeton est à toi." })).toBeVisible();
}

async function claimLoggedOut(page: Page, code: string, pseudonym: string, text: string) {
  await page.goto(`/j/${code}?scan=1`);
  await page.getByRole("link", { name: /Lancer la chaîne|Je viens de recevoir ce jeton/ }).first().click();
  await page.getByLabel("Ton pseudo").fill(pseudonym);
  await page.getByRole("button", { name: "Continuer avec ce pseudo" }).click();
  await fillStory(page, text);
  await save(page);
}

/** The "Mes jetons" card of a code, inside the group (region) named by this heading. */
function cardIn(page: Page, heading: string, code: string) {
  return page.getByRole("region", { name: heading }).locator(`[data-code="${code}"]`);
}

let a: { context: BrowserContext; page: Page };
let b: { context: BrowserContext; page: Page };

test("A creates an account right after launching a chain and finds the token", async ({ browser }) => {
  a = await newActor(browser);
  const { page } = a;
  await page.goto(`/j/${ACCOUNT_CODE}?scan=1`);
  await page.getByRole("link", { name: "Lancer la chaîne" }).first().click();
  await page.getByLabel("Ton pseudo").fill("Amandine");
  await page.getByRole("button", { name: "Créer un compte" }).click();
  await fillStory(page, STORY_A);
  await save(page);
  await expect(page).toHaveURL(new RegExp(`/j/${ACCOUNT_CODE}/thanks\\?account=1`));

  await expect(page.getByLabel("Email")).toBeFocused();
  await page.getByLabel("Email").fill(emailOf("amandine"));
  await page.getByLabel("Mot de passe").fill(PASSWORD);
  await page.getByLabel("J'accepte les conditions d'utilisation.").check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page).toHaveURL("/tokens");

  const card = cardIn(page, "En ce moment", ACCOUNT_CODE);
  await expect(card).toBeVisible();
  await expect(card).toContainText(/Chez toi depuis aujourd['’]hui/);

  await card.click();
  await expect(page.getByRole("heading", { name: "Ce jeton est entre tes mains" })).toBeVisible();
  await expect(page.getByText("Toi", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Je viens de recevoir ce jeton" })).toHaveCount(0);
});

test("B receives the token: A sees it passed on, with a new passage until she opens it", async ({ browser }) => {
  b = await newActor(browser);
  await claimLoggedOut(b.page, ACCOUNT_CODE, "Bruno", STORY_B);
  const { page } = a;
  await page.goto("/tokens");
  const card = cardIn(page, "Passés entre mes mains", ACCOUNT_CODE);
  await expect(card).toBeVisible();
  await expect(card).toContainText("Maintenant à");
  await expect(card).toContainText("1 nouveau passage");

  // The badge is cleared by a server action fired from the page: wait for its response before leaving.
  const seen = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes(`/j/${ACCOUNT_CODE}`));
  await card.getByRole("link").click();
  await expect(page.getByRole("heading", { name: "Ce jeton a continué sa route" })).toBeVisible();
  await seen;
  await page.goto("/tokens");
  await expect(cardIn(page, "Passés entre mes mains", ACCOUNT_CODE)).not.toContainText("nouveau passage");
});

test("A edits her story from the token page", async () => {
  const { page } = a;
  await page.goto(`/j/${ACCOUNT_CODE}`);
  await page.getByRole("link", { name: "Modifier mon récit" }).click();
  await page.getByRole("textbox").fill(STORY_A_EDITED);
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page).toHaveURL(new RegExp(`/j/${ACCOUNT_CODE}$`));
  await expect(page.getByText(STORY_A_EDITED)).toBeVisible();
  await expect(page.getByText(/^modifié le /)).toBeVisible();
});

test("C claims without an account, signs up, and attaches the passage", async ({ browser }) => {
  const c = await newActor(browser);
  const { page } = c;
  await claimLoggedOut(page, ATTACH_CODE, "Chloé", "Un livreur a rattrapé mon colis oublié.");
  await page.goto("/login?mode=signup&next=/tokens");
  await page.getByLabel("Email").fill(emailOf("chloe"));
  await page.getByLabel("Mot de passe").fill(PASSWORD);
  await page.getByLabel("J'ai 15 ans ou plus, ou l'accord d'un parent.").check();
  await page.getByLabel("J'accepte les conditions d'utilisation.").check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();

  await expect(page).toHaveURL(/\/account\/attach/);
  await expect(page.getByText(new RegExp(`${ATTACH_CODE} · Chloé`))).toBeVisible();
  await page.getByRole("button", { name: "Rattacher à mon compte" }).click();
  await expect(page).toHaveURL("/tokens");
  await expect(cardIn(page, "En ce moment", ATTACH_CODE)).toBeVisible();
  await c.context.close();
});

test("A logs back in from a claim page and publishes under her pseudonym", async ({ browser }) => {
  // Log out in her first browser, then come back from a clean one.
  await a.page.goto("/account");
  await a.page.getByRole("button", { name: "Me déconnecter" }).click();
  await expect(a.page).toHaveURL("/");
  await a.context.close();

  const fresh = await newActor(browser);
  a = fresh;
  const { page } = fresh;
  await page.goto(`/j/${ACCOUNT_CODE}/claim?scan=1`);
  await page.getByRole("link", { name: "Me connecter" }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel("Email").fill(emailOf("amandine"));
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Me connecter" }).click();

  await expect(page).toHaveURL(new RegExp(`/j/${ACCOUNT_CODE}/claim`));
  await expect(page.getByText(/Tu publies en tant que/)).toContainText("Amandine");
  await expect(page.getByText("changer", { exact: true })).toHaveCount(0);
  await fillStory(page, STORY_A_AGAIN, { loggedIn: true });
  await save(page);
  await expect(page.getByText("C'est le 3e passage du jeton")).toBeVisible();

  await page.goto("/tokens");
  await expect(cardIn(page, "En ce moment", ACCOUNT_CODE)).toBeVisible();
});

test("A deletes her account keeping her stories: they stay, under an anonymous holder", async () => {
  const { page } = a;
  await page.goto("/account");
  await page.getByText("Plus d'options").click();
  await page.getByRole("button", { name: "Supprimer mon compte" }).click();
  await page.getByRole("button", { name: "Les garder sans mon nom" }).click();
  await page.getByLabel("Ton mot de passe").fill(PASSWORD);
  await page.getByRole("button", { name: "Supprimer définitivement mon compte" }).click();
  await expect(page).toHaveURL("/");

  await b.page.goto(`/j/${ACCOUNT_CODE}`);
  await expect(b.page.getByText("Un détenteur anonyme").first()).toBeVisible();
  await expect(b.page.getByText("Amandine")).toHaveCount(0);
  await expect(b.page.getByText(STORY_A_EDITED)).toBeVisible();
  await a.context.close();
  await b.context.close();
});
