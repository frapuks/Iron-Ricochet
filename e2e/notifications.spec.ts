import { randomBytes } from "node:crypto";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { linkIn, waitForMail } from "./fixtures/mail";
import { waitForPush } from "./fixtures/push";
import { NOTIF_CODE } from "./fixtures/seed";

const STRASBOURG = { label: "Strasbourg", lat: 48.5734, lng: 7.7521 };
const COLMAR = { label: "Colmar", lat: 48.0794, lng: 7.3585 };
const salt = randomBytes(4).toString("hex");
const CAMILLE_EMAIL = `notif-${salt}@e2e.ricochet.test`;
const ENDPOINT = `https://push.e2e.test/${salt}`;
const ARRIVED = `Ton jeton ${NOTIF_CODE} vient d’arriver à Strasbourg.`;

// One former holder, one claimer: the tests build on each other.
test.describe.configure({ mode: "serial" });

async function newActor(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:3000",
    viewport: { width: 390, height: 844 },
    locale: "fr-FR",
    permissions: ["geolocation", "notifications"],
    geolocation: { latitude: STRASBOURG.lat, longitude: STRASBOURG.lng },
  });
  const page = await context.newPage();
  // Never reach the real Nominatim.
  await page.route("**/api/places/reverse**", (route) => route.fulfill({ json: STRASBOURG }));
  await page.route("**/api/places/search**", (route) => route.fulfill({ json: [COLMAR] }));
  return { context, page };
}

let camille: { context: BrowserContext; page: Page };

test("Camille launches the chain and turns on push and email for it", async ({ browser }) => {
  camille = await newActor(browser);
  const { context, page } = camille;

  // Headless Chromium has no push service: fake the browser side of the subscription.
  await context.addInitScript((endpoint) => {
    const bytes = (length: number, first?: number) => {
      const a = new Uint8Array(length).fill(7);
      if (first !== undefined) a[0] = first;
      return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    };
    const w = window as unknown as { __sub: unknown };
    w.__sub = null;
    // Headless Chromium reports "denied" even once the permission is granted.
    Object.defineProperty(Notification, "permission", { get: () => "granted" });
    Notification.requestPermission = async () => "granted";
    PushManager.prototype.subscribe = async () => {
      w.__sub = {
        endpoint,
        toJSON: () => ({ endpoint, keys: { p256dh: bytes(65, 4), auth: bytes(16) } }),
        unsubscribe: async () => {
          w.__sub = null;
          return true;
        },
      };
      return w.__sub as PushSubscription;
    };
    PushManager.prototype.getSubscription = async () => w.__sub as PushSubscription | null;
  }, ENDPOINT);

  await page.goto("/login?mode=signup");
  await page.getByLabel("Pseudo").fill("Camille");
  await page.getByLabel("Email").fill(CAMILLE_EMAIL);
  await page.getByLabel("Mot de passe").fill("mot-de-passe-de-camille");
  await page.getByLabel("J'ai 15 ans ou plus, ou l'accord d'un parent.").check();
  await page.getByLabel("J'accepte les conditions d'utilisation.").check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page).toHaveURL("/tokens");

  const mail = await waitForMail(CAMILLE_EMAIL, "Confirme ton adresse email");
  await page.goto(linkIn(mail.text, "/verify-email"));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ton adresse est confirmée.");

  await page.goto(`/j/${NOTIF_CODE}?scan=1`);
  await page.getByRole("link", { name: "Lancer la chaîne" }).first().click();
  await page.getByLabel(/^Pourquoi lances-tu cette chaîne/).fill("Je lance cette chaîne pour dire merci.");
  await page.getByLabel("J'ai 15 ans ou plus, ou l'accord d'un parent.").check();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { name: "Merci ! Ce jeton est à toi." })).toBeVisible();

  const section = page.getByText("Suivre son voyage").locator("xpath=ancestor::*[.//*[@role='switch']][1]");
  const push = section.getByRole("switch", { name: "Notification sur ce téléphone" });
  const email = section.getByRole("switch", { name: "Email" });
  await expect(push).toBeEnabled();
  await push.click();
  await expect(push).toHaveAttribute("aria-checked", "true");
  await expect(email).toBeEnabled();
  await email.click();
  await expect(email).toHaveAttribute("aria-checked", "true");
  await expect.poll(() => context.serviceWorkers().some((w) => w.url().endsWith("/sw.js"))).toBe(true);
});

test("Hugo receives the token: Camille gets the push and the email", async ({ browser }) => {
  const hugo = await newActor(browser);
  const { page } = hugo;
  await page.goto(`/j/${NOTIF_CODE}?scan=1`);
  await page.getByRole("link", { name: "Je viens de recevoir ce jeton" }).first().click();
  await page.getByLabel("Ton pseudo").fill("Hugo");
  await page.getByRole("button", { name: "Continuer avec ce pseudo" }).click();
  await page.getByLabel(/^Qu'est-ce qui s'est passé/).fill("Un inconnu m'a aidé à porter mes courses.");
  await page.getByLabel("J'ai 15 ans ou plus, ou l'accord d'un parent.").check();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { name: "Merci ! Ce jeton est à toi." })).toBeVisible();
  await hugo.context.close();

  const payload = await waitForPush(ENDPOINT);
  expect(payload.body).toBe(ARRIVED);
  expect(payload.url).toBe(`/j/${NOTIF_CODE}`);

  const mail = await waitForMail(CAMILLE_EMAIL, `Ton jeton ${NOTIF_CODE} vient d’arriver à Strasbourg`);
  expect(mail.text).toContain("/unsubscribe/");
  expect(mail.text).not.toContain("scan=1");
});

test("Camille sees the alert in the nav, the cards and the centre", async () => {
  const { page } = camille;
  await page.goto("/tokens");
  const nav = page.getByRole("navigation", { name: "Navigation principale" });
  await expect(nav.getByRole("link", { name: "Notifications, nouvelles notifications", exact: true })).toBeVisible();
  const card = page.getByRole("region", { name: "Passés entre mes mains" }).locator(`[data-code="${NOTIF_CODE}"]`);
  await expect(card.getByRole("button", { name: "Notification", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(card.getByRole("button", { name: "Email", exact: true })).toHaveAttribute("aria-pressed", "true");

  await page.goto("/notifications");
  const item = page.getByRole("button", { name: new RegExp(ARRIVED) });
  await expect(item.getByRole("img", { name: "Non lue" })).toBeVisible();
  await item.click();
  await expect(page).toHaveURL(`/j/${NOTIF_CODE}`);
  await expect(page.getByRole("heading", { name: "Ce jeton a continué sa route" })).toBeVisible();

  await page.goto("/notifications");
  await expect(page.getByText(ARRIVED)).toBeVisible();
  await expect(page.getByRole("img", { name: "Non lue" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Tout marquer lu" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
});

test("Camille stops the emails from the link in the mail", async () => {
  const { page } = camille;
  const mail = await waitForMail(CAMILLE_EMAIL, `Ton jeton ${NOTIF_CODE} vient d’arriver à Strasbourg`);
  await page.goto(linkIn(mail.text, "/unsubscribe/"));
  await page.getByRole("button", { name: "Arrêter les emails" }).click();
  await expect(page.getByText("C’est noté : plus d’email pour ce jeton.")).toBeVisible();

  await page.goto("/tokens");
  const card = page.getByRole("region", { name: "Passés entre mes mains" }).locator(`[data-code="${NOTIF_CODE}"]`);
  await expect(card.getByRole("button", { name: "Email", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(card.getByRole("button", { name: "Notification", exact: true })).toHaveAttribute("aria-pressed", "true");
  await camille.context.close();
});

test("a logged-out visitor is asked to log in on the centre", async ({ browser }) => {
  const hugo = await newActor(browser);
  await hugo.page.goto("/notifications");
  await expect(hugo.page.getByText("Connecte-toi pour suivre les nouvelles de tes jetons.")).toBeVisible();
  await hugo.context.close();
});
