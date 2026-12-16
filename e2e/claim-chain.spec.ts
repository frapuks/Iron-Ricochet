import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { CHAIN_CODE } from "./fixtures/seed";

const STRASBOURG = { label: "Strasbourg", lat: 48.5734, lng: 7.7521 };
const COLMAR = { label: "Colmar", lat: 48.0794, lng: 7.3585 };
const TOKEN_URL = `/j/${CHAIN_CODE}`;
const STORY = "Un inconnu m'a aidé à porter mes courses.";

// Serial, in file order: every test here shares CHAIN_CODE. The later tests run on the
// chain test 1 builds (passage mode), and tests 3 and 4 add passages, which would break
// test 1's "Lancer la chaîne" and ordinal checks if they ran first.
test.describe.configure({ mode: "serial" });

async function newActor(browser: Browser, geolocation = true): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:3000",
    viewport: { width: 390, height: 844 },
    locale: "fr-FR",
    ...(geolocation ? { permissions: ["geolocation"], geolocation: { latitude: 48.5734, longitude: 7.7521 } } : {}),
  });
  const page = await context.newPage();
  // Never reach the real Nominatim.
  await page.route("**/api/places/reverse**", (route) => route.fulfill({ json: STRASBOURG }));
  await page.route("**/api/places/search**", (route) => route.fulfill({ json: [COLMAR] }));
  return { context, page };
}

async function fillStoryStep(page: Page, pseudonym: string) {
  await page.getByLabel("Ton pseudo").fill(pseudonym);
  await page.getByRole("button", { name: "Continuer avec ce pseudo" }).click();
  await page.getByLabel(/^(Pourquoi lances-tu cette chaîne|Qu'est-ce qui s'est passé)/).fill(STORY);
}

async function submitWithDefaultPlace(page: Page) {
  await page.getByLabel("J'ai 15 ans ou plus, ou l'accord d'un parent.").check();
  const submit = page.getByRole("button", { name: "Enregistrer" });
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page.getByRole("heading", { name: "Merci ! Ce jeton est à toi." })).toBeVisible();
}

async function claim(page: Page, pseudonym: string, ordinal: string) {
  await page.goto(`${TOKEN_URL}?scan=1`);
  await page.getByRole("link", { name: /Lancer la chaîne|Je viens de recevoir ce jeton/ }).first().click();
  await fillStoryStep(page, pseudonym);
  await submitWithDefaultPlace(page);
  await expect(page.getByText(`C'est le ${ordinal} passage du jeton`)).toBeVisible();
}

test("a chain runs from the first holder to the fifth passage without accounts", async ({ browser }) => {
  const alice = await newActor(browser);
  await alice.page.goto(`${TOKEN_URL}?scan=1`);
  await expect(alice.page.getByRole("link", { name: "Lancer la chaîne" }).first()).toBeVisible();
  await claim(alice.page, "Alice", "1er");

  // The current holder gets no claim button, and the claim route bounces back.
  await alice.page.goto(`${TOKEN_URL}?scan=1`);
  await expect(alice.page.getByRole("link", { name: "Je viens de recevoir ce jeton" })).toHaveCount(0);
  await expect(alice.page.getByRole("heading", { name: "Ce jeton est entre tes mains" })).toBeVisible();
  await alice.page.goto(`${TOKEN_URL}/claim?scan=1`);
  await expect(alice.page).toHaveURL(new RegExp(`${TOKEN_URL}(\\?.*)?$`));

  const others: [string, string][] = [["Bob", "2e"], ["Carole", "3e"], ["David", "4e"], ["Emma", "5e"]];
  const actors: Page[] = [];
  for (const [name, ordinal] of others) {
    const actor = await newActor(browser);
    actors.push(actor.page);
    await claim(actor.page, name, ordinal);
  }
  await actors[3].goto(TOKEN_URL);
  await expect(actors[3].getByText("4 bonnes actions")).toBeVisible();

  // Alice, a former holder, adds her version of the Alice -> Bob passage.
  await alice.page.goto(TOKEN_URL);
  await expect(alice.page.getByRole("heading", { name: "Ce jeton a continué sa route" })).toBeVisible();
  const addVersion = alice.page.getByRole("link", { name: "Ajouter ma version" });
  await expect(addVersion).toHaveCount(1);
  await addVersion.click();
  await alice.page.getByLabel("Ta version").fill("Je lui ai porté ses sacs avec plaisir.");
  await alice.page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(alice.page.getByText("Le mot de Alice, qui a donné le jeton")).toBeVisible();
  await expect(alice.page.getByRole("link", { name: "Ajouter ma version" })).toHaveCount(0);

  // Bob scans again and claims again: the loop is allowed.
  await claim(actors[0], "Bob", "6e");
  await actors[0].goto(TOKEN_URL);
  await actors[0].getByRole("button", { name: /^Voir (1 autre passage|les \d+ autres passages)$/ }).first().click();
  // Bob received the token twice: exactly two passage entries carry his name (passages 2 and 6).
  const bobPassages = actors[0]
    .locator("main article")
    .filter({ has: actors[0].getByText("Bob", { exact: true }) });
  await expect(bobPassages).toHaveCount(2);

  for (const context of [alice.context, ...actors.map((p) => p.context())]) await context.close();
});

test("the submit buttons stay disabled with a hint until the form is complete", async ({ browser }) => {
  const { context, page } = await newActor(browser);
  await page.goto(`${TOKEN_URL}/claim?scan=1`);
  const next = page.getByRole("button", { name: "Continuer avec ce pseudo" });
  await expect(next).toBeDisabled();
  await expect(page.getByText("Pour continuer : choisis un pseudo.")).toBeVisible();
  await page.getByLabel("Ton pseudo").fill("Zoé");
  await next.click();

  await page.getByLabel(/^(Pourquoi|Qu'est-ce)/).fill("ab");
  const submit = page.getByRole("button", { name: "Enregistrer" });
  await expect(submit).toBeDisabled();
  await expect(page.getByText(/Pour enregistrer\s:\s.*écris au moins 3 caractères/)).toBeVisible();
  await page.getByLabel(/^(Pourquoi|Qu'est-ce)/).fill("abc");
  await expect(page.getByText(/Pour enregistrer\s:\s.*confirme ton âge/)).toBeVisible();
  await expect(submit).toBeDisabled();
  await page.getByLabel("J'ai 15 ans ou plus, ou l'accord d'un parent.").check();
  await expect(submit).toBeEnabled();
  await context.close();
});

test("without geolocation, a place found by search is enough", async ({ browser }) => {
  const { context, page } = await newActor(browser, false);
  await page.goto(`${TOKEN_URL}/claim?scan=1`);
  await fillStoryStep(page, "Yann");
  await page.getByLabel("J'ai 15 ans ou plus, ou l'accord d'un parent.").check();
  await expect(page.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
  await expect(page.getByText(/Pour enregistrer\s:\s.*choisis un lieu/)).toBeVisible();
  await page.getByRole("searchbox", { name: "Chercher une ville" }).fill("Colmar");
  await page.getByRole("button", { name: "Colmar" }).click();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { name: "Merci ! Ce jeton est à toi." })).toBeVisible();
  await context.close();
});

test("when place lookups fail, a typed city name next to the point is enough", async ({ browser }) => {
  const { context, page } = await newActor(browser);
  // Registered last, so it wins over newActor's reverse stub: the lookup service is down.
  await page.route("**/api/places/reverse**", (route) => route.fulfill({ status: 503, json: { error: "unavailable" } }));
  await page.goto(`${TOKEN_URL}/claim?scan=1`);
  await fillStoryStep(page, "Inès");
  await page.getByLabel("J'ai 15 ans ou plus, ou l'accord d'un parent.").check();
  await expect(page.getByText("La recherche de lieux ne répond pas. Réessaie dans un instant.")).toBeVisible();
  const submit = page.getByRole("button", { name: "Enregistrer" });
  await expect(submit).toBeDisabled();
  await page.getByLabel("Nom de la ville").fill("Strasbourg");
  await page.getByRole("button", { name: "Ville seulement" }).click();
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page.getByRole("heading", { name: "Merci ! Ce jeton est à toi." })).toBeVisible();
  await context.close();
});
