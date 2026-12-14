import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { hashPassword } from "../../src/server/password";

// Plain SQL on purpose: Playwright loads this file as CommonJS and cannot load the
// generated Prisma client (ESM only). Table and column names follow prisma/schema.prisma.

export const NEW_CODE = "E2EA-NEUF-2222";
export const VOYAGE_CODE = "E2EA-VYGE-3333";
export const CHAIN_CODE = "E2EA-CHAN-4444";
export const EDIT_CODE = "E2EA-EDTR-5555";
export const ACCOUNT_CODE = "E2EA-ACCT-5555";
export const ATTACH_CODE = "E2EA-ATCH-6666";
export const REPORT_CODE = "E2EA-RPRT-7777";
export const MONTH_CODE = "E2EA-MNTH-9999";
export const NOTIF_CODE = "E2EA-NTFC-8888";
export const EDIT_TEXT = "Une passante m'a rendu mon sac oublié sur le banc.";
export const HIDDEN_TEXT = "SECRET-HIDDEN-TEXT";

// Test-only credentials, not secrets.
export const E2E_ADMIN = { email: "admin@e2e.ricochet.test", password: "e2e-admin-password" };
export const E2E_USER = { email: "user@e2e.ricochet.test", password: "e2e-user-password" };
export const E2E_AUTHOR = { email: "author@e2e.ricochet.test", password: "e2e-author-password" };

const BATCH_NAME = "e2e";
const HOLDER_PREFIX = "e2e-";

const CITIES = {
  mulhouse: { label: "Mulhouse", lat: 47.7508, lng: 7.3359 },
  colmar: { label: "Colmar", lat: 48.0794, lng: 7.3585 },
  selestat: { label: "Sélestat", lat: 48.2595, lng: 7.4541 },
  strasbourg: { label: "Strasbourg", lat: 48.5734, lng: 7.7521 },
};

type Role = "ORIGIN" | "RECEIVER" | "GIVER";
type Step = {
  type: "ORIGIN" | "GOOD_DEED";
  date: string;
  city: keyof typeof CITIES;
  giver: string | null;
  receiver: string;
  stories: { role: Role; author: string; text: string; hidden?: boolean }[];
};

// Steps (by index) whose passage consents to the token of the month: Julien, Nadia, Sara (hidden story), Camille.
const MONTH_CONSENT = new Set([0, 1, 4, 6]);

// Oldest first. 7 passages, 4 distinct cities, one masked story, two giver stories.
const STEPS: Step[] = [
  {
    type: "ORIGIN", date: "2026-03-03", city: "mulhouse", giver: null, receiver: "Julien",
    stories: [{ role: "ORIGIN", author: "Julien", text: "Je lance cette chaîne pour remercier celles et ceux qui m'ont aidé cette année." }],
  },
  {
    type: "GOOD_DEED", date: "2026-04-12", city: "colmar", giver: "Julien", receiver: "Nadia",
    stories: [{ role: "RECEIVER", author: "Nadia", text: "Quelqu'un a payé mon café quand j'avais oublié mon portefeuille." }],
  },
  {
    type: "GOOD_DEED", date: "2026-05-20", city: "colmar", giver: "Nadia", receiver: "Léo",
    stories: [{ role: "RECEIVER", author: "Léo", text: "Un voisin m'a prêté son escabeau un dimanche soir." }],
  },
  {
    type: "GOOD_DEED", date: "2026-07-02", city: "selestat", giver: "Léo", receiver: "Thomas",
    stories: [
      { role: "RECEIVER", author: "Thomas", text: "Ma voisine a gardé mon chat pendant une semaine d'hospitalisation." },
      { role: "GIVER", author: "Léo", text: "Ça m'a pris dix minutes, ça valait le coup." },
    ],
  },
  {
    type: "GOOD_DEED", date: "2026-09-18", city: "selestat", giver: "Thomas", receiver: "Sara",
    stories: [{ role: "RECEIVER", author: "Sara", text: HIDDEN_TEXT, hidden: true }],
  },
  {
    type: "GOOD_DEED", date: "2026-10-30", city: "strasbourg", giver: "Sara", receiver: "Hugo",
    stories: [{ role: "RECEIVER", author: "Hugo", text: "Une inconnue m'a aidé à porter mes courses jusqu'en haut." }],
  },
  {
    type: "GOOD_DEED", date: "2026-11-14", city: "strasbourg", giver: "Hugo", receiver: "Camille",
    stories: [
      { role: "RECEIVER", author: "Camille", text: "Mon pneu a crevé sur le chemin du travail. Un inconnu s'est arrêté pour m'aider." },
      { role: "GIVER", author: "Hugo", text: "Elle avait l'air tellement dépitée." },
    ],
  },
];

export async function seedE2e(databaseUrl: string): Promise<void> {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query("BEGIN");
    await clean(client);
    await client.query("DELETE FROM token_lookup_failures");

    for (const [account, role] of [[E2E_ADMIN, "ADMIN"], [E2E_USER, "USER"], [E2E_AUTHOR, "USER"]] as const) {
      await client.query(
        "INSERT INTO users (id, email, password_hash, pseudonym, role, locale, email_verified) VALUES ($1, $2, $3, 'E2E', $4, 'fr', true)",
        [randomUUID(), account.email, await hashPassword(account.password), role],
      );
    }

    const batchId = randomUUID();
    await client.query("INSERT INTO batches (id, name, quantity) VALUES ($1, $2, 6)", [batchId, BATCH_NAME]);
    const newTokenId = randomUUID();
    const voyageTokenId = randomUUID();
    await client.query("INSERT INTO tokens (id, code, batch_id) VALUES ($1, $2, $4), ($3, $5, $4), ($6, $7, $4)", [
      newTokenId, NEW_CODE, voyageTokenId, batchId, VOYAGE_CODE, randomUUID(), CHAIN_CODE,
    ]);

    // Two tokens with no passage, for the account journey.
    await client.query("INSERT INTO tokens (id, code, batch_id) VALUES ($1, $2, $3), ($4, $5, $3)", [
      randomUUID(), ACCOUNT_CODE, batchId, randomUUID(), ATTACH_CODE,
    ]);

    // A token whose only story belongs to E2E_USER: the edit test starts from it.
    const editTokenId = randomUUID();
    await client.query("INSERT INTO tokens (id, code, batch_id) VALUES ($1, $2, $3)", [editTokenId, EDIT_CODE, batchId]);
    const editorId = randomUUID();
    await client.query(
      "INSERT INTO holders (id, pseudonym, browser_token, user_id) SELECT $1, 'E2E', $2, id FROM users WHERE email = $3",
      [editorId, `${HOLDER_PREFIX}Editor`, E2E_USER.email],
    );
    const editPassageId = randomUUID();
    await client.query(
      `INSERT INTO passages (id, token_id, receiver_id, type, date, lat, lng, location_precision, location_label)
       VALUES ($1, $2, $3, 'ORIGIN', '2026-11-20', $4, $5, 'CITY', $6)`,
      [editPassageId, editTokenId, editorId, CITIES.colmar.lat, CITIES.colmar.lng, CITIES.colmar.label],
    );
    await client.query(
      `INSERT INTO stories (id, passage_id, author_id, author_role, text, language, updated_at)
       VALUES ($1, $2, $3, 'ORIGIN', $4, 'fr', now())`,
      [randomUUID(), editPassageId, editorId, EDIT_TEXT],
    );

    // A token with no passage, for the notification journey.
    await client.query("INSERT INTO tokens (id, code, batch_id) VALUES ($1, $2, $3)", [randomUUID(), NOTIF_CODE, batchId]);

    await seedReportToken(client, batchId);
    await seedMonthToken(client, batchId);

    const holders = new Map<string, string>();
    for (const name of new Set(STEPS.flatMap((s) => [s.receiver, ...(s.giver ? [s.giver] : [])]))) {
      const id = randomUUID();
      holders.set(name, id);
      await client.query("INSERT INTO holders (id, pseudonym, browser_token) VALUES ($1, $2, $3)", [
        id, name, `${HOLDER_PREFIX}${name}`,
      ]);
    }

    for (const step of STEPS) {
      const city = CITIES[step.city];
      const passageId = randomUUID();
      await client.query(
        `INSERT INTO passages (id, token_id, giver_id, receiver_id, type, date, lat, lng, location_precision, location_label)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'CITY', $9)`,
        [
          passageId, voyageTokenId, step.giver ? holders.get(step.giver) : null, holders.get(step.receiver),
          step.type, step.date, city.lat, city.lng, city.label,
        ],
      );
      for (const story of step.stories) {
        await client.query(
          `INSERT INTO stories (id, passage_id, author_id, author_role, text, language, hidden, updated_at)
           VALUES ($1, $2, $3, $4, $5, 'fr', $6, now())`,
          [randomUUID(), passageId, holders.get(story.author), story.role, story.text, story.hidden ?? false],
        );
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

/** The token of the current Paris month: the same journey as VOYAGE, with consent on some passages. */
async function seedMonthToken(client: Client, batchId: string): Promise<void> {
  const tokenId = randomUUID();
  await client.query("INSERT INTO tokens (id, code, batch_id) VALUES ($1, $2, $3)", [tokenId, MONTH_CODE, batchId]);
  const holders = new Map<string, string>();
  for (const name of new Set(STEPS.flatMap((s) => [s.receiver, ...(s.giver ? [s.giver] : [])]))) {
    const id = randomUUID();
    holders.set(name, id);
    await client.query("INSERT INTO holders (id, pseudonym, browser_token) VALUES ($1, $2, $3)", [
      id, name, `${HOLDER_PREFIX}mois-${name}`,
    ]);
  }
  for (const [index, step] of STEPS.entries()) {
    const city = CITIES[step.city];
    const passageId = randomUUID();
    await client.query(
      `INSERT INTO passages (id, token_id, giver_id, receiver_id, type, date, lat, lng, location_precision, location_label, token_of_the_month_consent)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'CITY', $9, $10)`,
      [
        passageId, tokenId, step.giver ? holders.get(step.giver) : null, holders.get(step.receiver),
        step.type, step.date, city.lat, city.lng, city.label, MONTH_CONSENT.has(index),
      ],
    );
    for (const story of step.stories) {
      await client.query(
        `INSERT INTO stories (id, passage_id, author_id, author_role, text, language, hidden, updated_at)
         VALUES ($1, $2, $3, $4, $5, 'fr', $6, now())`,
        [randomUUID(), passageId, holders.get(story.author), story.role, story.text, story.hidden ?? false],
      );
    }
  }
  await client.query("DELETE FROM tokens_of_the_month WHERE month = date_trunc('month', now() AT TIME ZONE 'Europe/Paris')::date");
  await client.query(
    "INSERT INTO tokens_of_the_month (id, token_id, month) VALUES ($1, $2, date_trunc('month', now() AT TIME ZONE 'Europe/Paris')::date)",
    [randomUUID(), tokenId],
  );
}

/**
 * A token with three passages, for the moderation journey: a plain origin (Julien), a receiver attached to
 * E2E_AUTHOR (Léo, whose story gets reported) and a plain receiver (Nina).
 */
async function seedReportToken(client: Client, batchId: string): Promise<void> {
  const tokenId = randomUUID();
  await client.query("INSERT INTO tokens (id, code, batch_id) VALUES ($1, $2, $3)", [tokenId, REPORT_CODE, batchId]);
  const nonce = randomUUID();
  const julien = randomUUID();
  const leo = randomUUID();
  const nina = randomUUID();
  await client.query("INSERT INTO holders (id, pseudonym, browser_token) VALUES ($1, 'Julien', $2), ($3, 'Nina', $4)", [
    julien, `${HOLDER_PREFIX}julien-${nonce}`, nina, `${HOLDER_PREFIX}nina-${nonce}`,
  ]);
  await client.query(
    "INSERT INTO holders (id, pseudonym, browser_token, user_id) SELECT $1, 'Léo', $2, id FROM users WHERE email = $3",
    [leo, `${HOLDER_PREFIX}leo-${nonce}`, E2E_AUTHOR.email],
  );
  const steps = [
    { giver: null, receiver: julien, type: "ORIGIN", date: "2026-11-01", role: "ORIGIN", text: "Je lance cette chaîne pour remercier tous ceux qui m'ont aidé." },
    { giver: julien, receiver: leo, type: "GOOD_DEED", date: "2026-11-10", role: "RECEIVER", text: "Ma voisine Sophie, au 12 de notre rue, a gardé mon chien." },
    { giver: leo, receiver: nina, type: "GOOD_DEED", date: "2026-11-20", role: "RECEIVER", text: "Trouvé sur Internet, je le prends !" },
  ] as const;
  for (const step of steps) {
    const passageId = randomUUID();
    await client.query(
      `INSERT INTO passages (id, token_id, giver_id, receiver_id, type, date, lat, lng, location_precision, location_label)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'CITY', $9)`,
      [passageId, tokenId, step.giver, step.receiver, step.type, step.date, CITIES.colmar.lat, CITIES.colmar.lng, CITIES.colmar.label],
    );
    await client.query(
      `INSERT INTO stories (id, passage_id, author_id, author_role, text, language, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'fr', now())`,
      [randomUUID(), passageId, step.receiver, step.role, step.text],
    );
  }
}

/** Deletes in foreign-key order: stories, passages, e2e holders, tokens, batch. */
async function clean(client: Client): Promise<void> {
  // Decisions point at their admin (RESTRICT), so they go before the users.
  await client.query("DELETE FROM moderation_decisions WHERE admin_id IN (SELECT id FROM users WHERE email LIKE '%@e2e.ricochet.test')");
  await client.query("DELETE FROM auth_events");
  const tokenIds = `SELECT t.id FROM tokens t JOIN batches b ON b.id = t.batch_id WHERE b.name = $1`;
  await client.query(`DELETE FROM tokens_of_the_month WHERE token_id IN (${tokenIds})`, [BATCH_NAME]);
  await client.query(`DELETE FROM stories WHERE passage_id IN (SELECT id FROM passages WHERE token_id IN (${tokenIds}))`, [BATCH_NAME]);
  await client.query(`DELETE FROM passages WHERE token_id IN (${tokenIds})`, [BATCH_NAME]);
  await client.query("DELETE FROM holders WHERE browser_token LIKE $1", [`${HOLDER_PREFIX}%`]);
  // Holders attached to an e2e account (journey claims) would block the user delete.
  await client.query("DELETE FROM holders WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@e2e.ricochet.test')");
  // After the holders: deleting a user only unlinks its holders (SET NULL), which would leave them behind.
  await client.query("DELETE FROM users WHERE email LIKE '%@e2e.ricochet.test'");
  await client.query(`DELETE FROM tokens WHERE id IN (${tokenIds})`, [BATCH_NAME]);
  await client.query("DELETE FROM batches WHERE name = $1", [BATCH_NAME]);
}
