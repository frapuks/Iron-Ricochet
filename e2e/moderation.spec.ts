import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { waitForMail } from "./fixtures/mail";
import { E2E_ADMIN, REPORT_CODE } from "./fixtures/seed";

const LEO_TEXT = "Ma voisine Sophie, au 12 de notre rue, a gardé mon chien.";
const HIDDEN_NOTICE = "Ce récit a été masqué par la modération.";
const THANKS = "Merci, nous allons examiner ce signalement.";

async function logIn(page: Page, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email").fill(E2E_ADMIN.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(E2E_ADMIN.password);
  await page.getByRole("button", { name: "Me connecter" }).click();
}

const card = (page: Page, text: string): Locator => page.locator("article").filter({ hasText: text });

/** Fills the « Signaler » sheet of `article` and sends it; returns the dialog. */
async function report(page: Page, article: Locator, reason: string, explanation: string, email: string): Promise<Locator> {
  await article.getByRole("button", { name: "Signaler" }).click();
  const dialog = page.getByRole("dialog", { name: "Signaler ce contenu" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel(reason, { exact: true }).check();
  await dialog.getByLabel("Explique pourquoi tu signales").fill(explanation);
  await dialog.getByLabel("Ton email").fill(email);
  await dialog.getByRole("button", { name: "Envoyer" }).click();
  await expect(dialog.getByText(THANKS)).toBeVisible();
  return dialog;
}

/** Queue cards of the reported token, in queue order. */
const queueCards = (page: Page, reason?: string): Locator => {
  const cards = page.getByRole("link").filter({ hasText: REPORT_CODE });
  return reason ? cards.filter({ hasText: reason }) : cards;
};

async function newContext(browser: Browser, viewport: { width: number; height: number }) {
  const context = await browser.newContext({ viewport, locale: "fr-FR" });
  return { context, page: await context.newPage() };
}

/** Unfolds every « Voir … autres passages » of a token history: the reported stories are in the middle. */
async function unfold(page: Page) {
  const gaps = page.getByRole("button", { name: /^Voir (1 autre passage|les \d+ autres passages)$/ });
  while ((await gaps.count()) > 0) await gaps.first().click();
}

test("a reported content is handled end to end, on desktop and on a phone", async ({ browser }) => {
  const reporterEmail = `reporter-${randomUUID().slice(0, 8)}@e2e.ricochet.test`;
  const reporter = await newContext(browser, { width: 390, height: 844 });
  const desktop = await newContext(browser, { width: 1280, height: 800 });
  const phone = await newContext(browser, { width: 390, height: 844 });
  const rp = reporter.page;
  const dp = desktop.page;
  const pp = phone.page;

  await test.step("the reporter flags a story and it is hidden at once", async () => {
    await rp.goto(`/j/${REPORT_CODE}?scan=1`);
    await unfold(rp);
    const leo = card(rp, LEO_TEXT);
    await leo.getByRole("button", { name: "Signaler" }).click();
    const dialog = rp.getByRole("dialog", { name: "Signaler ce contenu" });
    const send = dialog.getByRole("button", { name: "Envoyer" });
    await expect(send).toBeDisabled();
    await expect(dialog.getByText("Pour envoyer : choisis un motif, explique en quelques mots et indique ton email.")).toBeVisible();
    await dialog.getByLabel("Ce récit me concerne", { exact: true }).check();
    await dialog.getByLabel("Explique pourquoi tu signales").fill("Je suis Sophie, mon adresse apparaît.");
    await dialog.getByLabel("Ton email").fill(reporterEmail);
    await expect(send).toBeEnabled();
    await send.click();
    await expect(dialog.getByText(THANKS)).toBeVisible();
    await expect(dialog.getByText("Ce contenu est masqué en attendant notre vérification.")).toBeVisible();
    await dialog.getByRole("button", { name: "Fermer" }).first().click();
    await expect(dialog).toBeHidden();
    await expect(card(rp, "Léo").getByText(HIDDEN_NOTICE)).toBeVisible();
    await expect(card(rp, "Léo").getByRole("button", { name: "Signaler" })).toHaveCount(0);
    await expect(rp.getByText(LEO_TEXT)).toHaveCount(0);
  });

  await test.step("the author is told", async () => {
    await waitForMail("author@e2e.ricochet.test", "Ton récit a été masqué");
  });

  await test.step("the reporter flags a pseudonym and a claim", async () => {
    const julien = card(rp, "Julien");
    const d1 = await report(rp, julien, "Pseudo inapproprié", "Ce pseudo n'a rien à faire ici.", reporterEmail);
    await expect(d1.getByText("Ce contenu est masqué en attendant notre vérification.")).toHaveCount(0);
    await d1.getByRole("button", { name: "Fermer" }).first().click();
    await expect(d1).toBeHidden();

    const nina = card(rp, "Nina");
    const d2 = await report(
      rp,
      nina,
      "Réclamation abusive (jeton enregistré sans l'avoir reçu)",
      "J'ai toujours ce jeton dans ma poche.",
      reporterEmail,
    );
    await expect(d2.getByText("Ce contenu est masqué en attendant notre vérification.")).toHaveCount(0);
    await d2.getByRole("button", { name: "Fermer" }).first().click();
    await expect(d2).toBeHidden();
  });

  await test.step("the admin handles the queue on desktop", async () => {
    await logIn(dp, "/admin");
    await expect(dp).toHaveURL("/admin/reports");
    await expect(dp.getByRole("link", { name: /^Signalements\s*\d/ }).first()).toBeVisible();

    // The hidden story comes before the reports of the same token that hide nothing.
    const cards = queueCards(dp);
    await expect(cards.first()).toContainText("Ce récit me concerne");
    await expect(cards.first()).toContainText("Masqué");

    await queueCards(dp, "Pseudo inapproprié").click();
    await expect(dp).toHaveURL(/\?item=/);
    await expect(dp.getByRole("heading", { level: 2, name: "Pseudo inapproprié" })).toBeVisible();
    await expect(dp.getByText("Pseudo affiché : « Julien »")).toBeVisible();
    await expect(dp.getByText(reporterEmail).first()).toBeVisible();
    await expect(dp.getByText("Simple scan du jeton").first()).toBeVisible();
    await expect(dp.getByText("Julien · pseudo sans compte")).toBeVisible();
    await dp.getByRole("button", { name: "Remplacer le pseudo" }).click();
    await expect(queueCards(dp, "Pseudo inapproprié")).toHaveCount(0);

    await queueCards(dp, "Réclamation abusive").click();
    await expect(dp.getByRole("heading", { level: 2, name: /^Réclamation abusive/ })).toBeVisible();
    await dp.getByRole("button", { name: "Marquer contesté" }).click();
    await expect(queueCards(dp, "Réclamation abusive")).toHaveCount(0);
  });

  await test.step("the admin hides the story from a phone", async () => {
    await logIn(pp, "/admin/reports");
    const tabs = pp.getByRole("navigation", { name: "Navigation admin" });
    for (const name of ["Signalements", "Jetons", "Utilisateurs", "Journal"]) {
      await expect(tabs.getByRole("link", { name: new RegExp(`^${name}`) })).toBeVisible();
    }
    // The desktop admin already treated the two other reports: the story report is the only one left.
    await queueCards(pp, "Ce récit me concerne").click();
    await expect(pp).toHaveURL(/\?item=/);
    await expect(pp.getByText(/1 sur \d+/)).toBeVisible();
    await expect(pp.getByText("Masqué automatiquement")).toBeVisible();
    const hide = pp.getByRole("button", { name: "Masquer", exact: true });
    const remove = pp.getByRole("button", { name: "Supprimer", exact: true });
    await expect(hide).toBeInViewport();
    // « Masquer » is always reachable in the bar fixed at the bottom; « Supprimer » is lower in the record, behind that bar until scrolled.
    await expect(remove).toBeVisible();
    const [hideBox, removeBox] = [await hide.boundingBox(), await remove.boundingBox()];
    expect(removeBox!.y).toBeGreaterThan(hideBox!.y);
    await hide.click();
    await expect(pp).toHaveURL(/\/admin\/reports(\?item=.*)?$/);
    await expect(queueCards(pp)).toHaveCount(0);
  });

  await test.step("the public page shows the decisions", async () => {
    await rp.goto(`/j/${REPORT_CODE}?scan=1`);
    await unfold(rp);
    await expect(card(rp, "Pseudo masqué")).toBeVisible();
    await expect(rp.getByText("Julien")).toHaveCount(0);
    await expect(card(rp, "Passage contesté")).toBeVisible();
    await expect(rp.getByText("Trouvé sur Internet")).toHaveCount(0);
    await expect(rp.getByText(HIDDEN_NOTICE)).not.toHaveCount(0);
    await expect(rp.getByText(LEO_TEXT)).toHaveCount(0);
  });

  await test.step("the reporter is told", async () => {
    await waitForMail(reporterEmail, "Ton signalement a été traité");
  });

  await test.step("the journal and the restore", async () => {
    await dp.goto("/admin/log");
    for (const action of ["Pseudo remplacé", "Marqué contesté", "Masqué"]) {
      await expect(
        dp.getByRole("listitem").filter({ hasText: action }).filter({ hasText: `jeton ${REPORT_CODE}` }).first(),
      ).toBeVisible();
    }

    await dp.goto("/admin/tokens");
    await dp.getByLabel("Rechercher un jeton").fill("e2ea rprt 7777");
    await dp.getByRole("button", { name: "Rechercher" }).click();
    await expect(dp).toHaveURL(`/admin/tokens/${REPORT_CODE}`);
    await expect(dp.getByText(LEO_TEXT)).toBeVisible();
    await expect(dp.getByText("Masqué", { exact: true }).first()).toBeVisible();
    // Nina's passage is disputed too, so scope the button to the block holding Léo's text (the innermost one).
    const leoBlock = dp
      .locator("div")
      .filter({ has: dp.getByText(LEO_TEXT) })
      .filter({ has: dp.getByRole("button", { name: "Rétablir", exact: true }) })
      .last();
    await leoBlock.getByRole("button", { name: "Rétablir", exact: true }).click();

    await expect(async () => {
      await rp.goto(`/j/${REPORT_CODE}?scan=1`);
      await unfold(rp);
      await expect(rp.getByText(LEO_TEXT)).toBeVisible({ timeout: 1000 });
    }).toPass();

    await dp.goto("/admin/log");
    await expect(dp.getByRole("listitem").filter({ hasText: "Rétabli" }).first()).toBeVisible();
  });

  await Promise.all([reporter.context.close(), desktop.context.close(), phone.context.close()]);
});
