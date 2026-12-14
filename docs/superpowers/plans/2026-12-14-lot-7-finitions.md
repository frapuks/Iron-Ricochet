# Lot 7 : Finitions et lancement — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Ricochet ready to open to the public:
- a token of the month is drawn automatically and shown on a public page and on the home page, with only the stories whose authors consented;
- the legal pages (mentions légales, confidentialité, CGU) exist in French and English, with `[à compléter]` placeholders for what only the owner knows;
- an accessibility pass runs, checked by axe in the e2e suite;
- the launch-blocking items left by earlier lots are closed.

**Architecture:**
- **The draw is a daily idempotent job.** A new `token-of-the-month` job runs every day at 00:05 Paris in the existing scheduler. It draws only when the current Paris month has no `TokenOfTheMonth` row. The unique `month` column is the guard: a re-run, a restart or a concurrent run never draws twice. No schema change: `TokenOfTheMonth` (`tokenId`, `month @db.Date @unique`) and `Passage.tokenOfTheMonthConsent` already exist.
- **The public view is built on the server and filtered there.** `getTokenOfTheMonthView(now)` returns a dedicated type that holds no token code. It carries pseudonyms and story text only for passages that are « shared » (R7). Text is never loaded for the other passages. Coordinates are rounded to 2 decimals.
- **Legal pages are data, not JSON messages.** `src/legal/fr.ts` and `src/legal/en.ts` build a `LegalDoc` from `LegalFacts`. Durations come from code constants. The owner's identity comes from env vars, and an unset one renders as `[à compléter]`. One `LegalPage` component renders the three pages.
- **Hardening is small and local:**
  - a startup config check in `instrumentation.ts`;
  - an in-memory per-device limiter on `/api/places/*`;
  - global security headers in `next.config.ts`;
  - `robots.ts`.

**Tech Stack:** Next.js 16 App Router (server components, `robots.ts`, `headers()`), Prisma 7 + PostgreSQL 17, next-intl 4, Leaflet (static), Vitest + Testing Library, Playwright with `@axe-core/playwright` (new dev dependency).

**Spec:** `docs/conception.md`, sections:
- 6.1 (visibility), 6.4 (Jeton du mois), 6.5 (« Garde-fous »: 72 h in the mentions légales), 6.7, 6.8;
- 11 (charte), 12 (RGPD), 13 (cadre: éditeur en nom propre);
- 14.0, 14.5 (Accueil and footer), 14.9 (Jeton du mois), 15 (Lot 7), 16.

Mockups: `docs/maquettes/JetonDuMois.dc.html` and `docs/maquettes/Accueil.dc.html` (« Jeton du mois » block and footer). Deferred items: `lot1-deferred-followups` memory, triaged in « Out of scope / left for later » below.

## Global Constraints

- All Lot 1 to Lot 6 constraints still hold:
  - Code, comments and commits in English. UI in French (tutoiement) and English, with no hard-coded UI text. The parity test `src/i18n/messages.test.ts` passes.
  - Mobile first at 390 px, with the palette and shapes of `src/app/globals.css`. No white text on `#D96248`.
  - No explanation text except for a real reason. Every greyed-out submit has its `SubmitHint` sentence.
  - DB tests use `describe.skipIf(!process.env.DATABASE_URL)`, a random salt and cleanup in `afterAll`, and never assert a global count. The dev database (localhost:5434) is shared by parallel test files.
  - Never start, stop or change Docker containers.
- **No schema change is planned.** If one becomes necessary:
  1. write the migration with `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script > prisma/migrations/<ts>_<name>/migration.sql`;
  2. apply it with `npx prisma migrate deploy` (`migrate dev` refuses non-interactive runs);
  3. CI runs a drift check.
- **One new dependency:** `@axe-core/playwright` (devDependency). Nothing else.
- **No secret and no personal data in the repo.** Every new env var goes in three places, with an empty or safe default:
  - `.env.example`;
  - `docker-compose.yml` (`${VAR:-}` passthrough);
  - `docs/deploiement.md`.
- New FR copy uses the typographic apostrophe `’`. Copy that a mockup shows is taken **word for word** from it. This plan fixes the other copy, and every text gets its English version.
- **Nothing to win.** The public page shows only the counts of 14.9 (« X bonnes actions · Y villes »). No other counter.
- **The token code never appears on the public page or on the home block** (R8): not in the text, not in a link, not in an `aria-label`, not in the metadata.
- Tests that create `TokenOfTheMonth` rows use a salted month in a year ≥ 2200. Cleanup deletes those rows **before** the tokens, because the foreign key restricts deletion.

## Rulings (made before execution)

- **R1. When the draw runs.**
  - The job runs **daily at 00:05 Paris** and draws only when the current Paris month has no row yet.
  - On the 1st, this is the monthly draw of spec 6.4. The other days only matter for the launch month, or for a month where no token was eligible on the 1st.
  - Cost if wrong: change the slot to `dayOfMonth: 1` (one line).
- **R2. Idempotency.**
  - `drawTokenOfTheMonth` first checks whether the month already has a row. An insert that hits P2002 means another run won, and the result is `exists`.
  - A re-run, a stale-run reclaim or a restart never draws again. No new table and no migration.
  - Cost: none.
- **R3. Eligibility.** A token can be drawn when it is `ACTIVE` and has at least one passage that:
  - has `tokenOfTheMonthConsent` true;
  - is not disputed;
  - has a **visible** (not hidden) `RECEIVER` or `ORIGIN` story.

  Cost if wrong: one `where` clause.
- **R4. No repeat.** Last month's token is left out when another token is eligible. Cost: one filter.
- **R5. No eligible token.**
  - No row is written, the home block stays hidden, and `/token-of-the-month` shows « Pas de jeton du mois pour l’instant. » with a link home (HTTP 200, noindex).
  - The daily job tries again the next day (R1).
- **R6. No redraw during the month.** The drawn token stays even if moderation or an account deletion later removes all its shared stories. The page then shows neutral cards only. Cost: a bland page until the next month.
- **R7. What the public page shows for each passage.**
  - « **Shared** » means: consent, not disputed, and a receiver story (origin story for the ORIGIN passage) that exists and is not hidden. A shared passage shows the full card: display name, date · city, the story, « modifié le … » and « Signaler ».
  - Every other passage shows a **neutral** card per the mockup: « Une bonne action à {city} » and the date. The origin uses « Une chaîne lancée à {city} » with the « Point de départ » pill. A disputed passage adds the « Passage contesté » pill.
  - **Giver versions are never shown.** The consent box is the receiver's, and it reads « J’accepte que **ce récit** soit publié… ».
  - Names: a masked pseudonym shows « Pseudo masqué »; an anonymous holder shows « Un détenteur anonyme ».
  - Cost: copy and a filter.
- **R8. The token code is hidden** (a deviation from the 14.9 mockup, which shows it).
  - With the code, `/j/<code>?scan=1` shows the full history, non-consented stories included, and the « Je viens de recevoir ce jeton » button, to anyone. Consent (6.1, 12) wins.
  - The public subtitle is « 13 bonnes actions · 6 villes », and nothing links to `/j/<code>`.
  - Cost if wrong: showing the code is one line, but the token page access rules would then need rework.
- **R9. Maps.**
  - Public coordinates are rounded to 2 decimals (about 1 km).
  - The home block draws an SVG sketch, so the home page loads no Leaflet and no OSM tile. The public page uses the Leaflet map.
  - Cost: a less precise public map.
- **R10. « En direct ».** The page is rendered from the database on every request (dynamic). No polling and no websocket.
- **R11. Indexing.**
  - `/token-of-the-month` is `noindex`: there are no archives, and consent covers publication on the site, not search caches.
  - The home page stays indexable, and its two excerpts change every month.
  - A new `robots.txt` disallows `/admin`, `/api/`, `/j/`, `/account`, `/tokens`, `/notifications`, `/unsubscribe/`, `/login`, `/reset-password`, `/verify-email` and `/confirm-email`.
  - Cost: one metadata line.
- **R12. Routes.**
  - The new routes are `/token-of-the-month`, `/legal`, `/privacy` and `/terms`, in English like the existing ones. All of them use the `(main)` layout (header and nav).
  - The mockup's back arrow is dropped: the « Accueil » nav item does that job.
- **R13. Reporting from the public page** reuses `ReportButton` and `reportAction` unchanged. For a stranger, the reporter relation is `SCAN`.
- **R14. Who fills in what on the legal pages.**
  - The owner's identity comes from env vars, so a home address never enters the public git history:
    - `LEGAL_PUBLISHER` (name);
    - `LEGAL_ADDRESS` (postal address);
    - `LEGAL_HOST` (host name and address; the Pi makes the owner the host too, spec 10 « À vérifier »);
    - `CONTACT_EMAIL`.
  - Unset → `[à compléter]` (FR) / `[to be completed]` (EN).
  - Durations that are not decided yet are written as placeholders in `src/legal/*.ts`, for the owner to edit: reports, the moderation log (with `subjectName`), backups, and the email provider's name.
  - Known durations come from code constants.
- **R15. Legal text lives in TS modules**, one per locale, not in `messages/*.json`. Parity is checked by section ids. Cost: a translator edits TS.
- **R16. Contact.**
  - `CONTACT_EMAIL`: when set, the footer shows « Contact » (`mailto:`), and the legal pages print the address.
  - Unset: the footer shows no Contact link, and the pages print the placeholder.
  - An invalid value stops the server at startup (R19).
- **R17. Footer.**
  - It appears on the home page only, with the mockup's three links: « Mentions légales · Confidentialité · Contact ». The tagline moves into it.
  - The CGU stay reachable from the sign-up checkboxes and from the links at the end of each legal page.
- **R18. No cookie banner.** The four cookies are strictly necessary or functional, and the privacy page lists them with their durations:
  - `ricochet_device`: 365 days;
  - `ricochet_holder`: 400 days;
  - `ricochet_session`: 90 days, sliding;
  - `NEXT_LOCALE`: 365 days.

  There is no analytics and no ads. Fonts are self-hosted by `next/font`.
- **R19. Startup config check.**
  - **Errors** stop the server:
    - `SMTP_HOST` set without `SMTP_FROM`;
    - `CONTACT_EMAIL` set but invalid;
    - `NODE_ENV=production` without `APP_URL`.
  - **Warnings** are logged:
    - only one or two of the three `VAPID_*` set;
    - production without `SMTP_HOST`.
- **R20. Places limit.**
  - In memory, per device, 30 requests per 60 s across `/api/places/search` and `/api/places/reverse`. Over the limit → 429 `{ error: "rate_limited" }` with `Retry-After: 60`.
  - Cookie-less clients share the bucket `"anonymous"`.
  - The client already treats any non-OK answer as « not responding ».
  - Cost: process-local, which is fine for one instance.
- **R21. Security headers on every route:**
  - `X-Content-Type-Options: nosniff`;
  - `Referrer-Policy: strict-origin-when-cross-origin`;
  - `X-Frame-Options: DENY`;
  - `Permissions-Policy: camera=(self), geolocation=(self), microphone=()`.

  HSTS is left to the reverse proxy. No CSP in V1 (Leaflet, inline styles).
- **R22. The account export becomes complete:**
  - notifications;
  - push devices, as the push service host and date only (never the keys or the full endpoint);
  - reports filed;
  - the account's own pseudonym even when it is masked (raw value + `pseudonymMasked` flag), on the profile and on its passages.
- **R23. Static map.**
  - The Leaflet map gets no zoom, no pan, no keyboard and no tooltips (city names are in the `aria-label`, the chips and the history).
  - Its OSM attribution is a real link rendered **outside** the `role="img"` element.
  - Cost: no zoom on desktop.
- **R24. Automated accessibility check.**
  - `e2e/a11y.spec.ts` runs axe with tags `wcag2a`, `wcag2aa`, `wcag21a` and `wcag21aa` on the key pages, and expects **zero** violations.
  - Best-practice rules are not enforced.
  - A selector may be excluded only for a third-party node that cannot be fixed, with a comment.
- **R25. E2E month row.** The e2e seed replaces the current Paris month's row with the e2e token `E2EA-MOIS-9999`. The dev database is shared; unit tests use years ≥ 2200.
- **R26. Admin recap double mail.** If writing `finishedAt` fails, a restart after 30 min re-sends the admin recap. This is accepted. The new draw job is protected by R2.

## Review Focus

1. **A non-consented story, a giver version, a hidden or disputed text, or the pseudonym of a non-shared passage reaches the public HTML** (the RSC payload included).
   - `JSON.stringify(view)` holds none of them (→ Task 2).
   - `page.content()` of the home page and of `/token-of-the-month` holds none of them (→ Task 9).
2. **The token code leaks** through text, a link, an `aria-label` or the metadata. → Task 2 (the view has no `code`), Task 3 (component tests), Task 9 (`page.content()` does not contain `E2EA-MOIS-9999`).
3. **The draw runs twice or on the wrong month:**
   - a concurrent draw;
   - a second run in the same month;
   - a Paris month boundary that UTC does not see (`2027-01-31T23:30:00Z` is February in Paris).

   Expected: exactly one row, for the Paris month. → Task 1.
4. **Thin data:**
   - no row this month;
   - a token whose shared stories were all hidden;
   - an origin-only token (same start and end city).

   Expected: no crash, the empty state or neutral cards, and the « À {city} » title. → Task 2, Task 3.
5. **Unset or wrong configuration:**
   - `LEGAL_*` and `CONTACT_EMAIL` unset → placeholders, never `null` or `undefined` on the page.
   - `SMTP_HOST` without `SMTP_FROM` → the server refuses to start.

   → Task 4, Task 6.

---

### Task 1: Token of the month draw and daily job

**Files:**
- Create: `src/server/token-of-the-month.ts` (+ db test `src/server/token-of-the-month.test.ts`).
- Modify:
  - `src/lib/paris-date.ts` (+ test);
  - `src/server/scheduler/jobs.ts`;
  - `src/server/scheduler/start.test.ts` (one assertion).

**Interfaces:**
- Produces (`paris-date.ts`, pure):
  - `parisMonth(now: Date): string`: `"YYYY-MM"` in Europe/Paris (`todayInParis(now).slice(0, 7)`).
  - `monthStartDate(month: string): Date`: `new Date(\`${month}-01T00:00:00Z\`)`, the value stored in `@db.Date`.
  - `previousMonth(month: string): string`: `"2027-01"` → `"2026-12"`.
- Produces (`token-of-the-month.ts`):
  - `findEligibleTokenIds(): Promise<string[]>`: R3, as one `db.token.findMany`:
    ```ts
    where: {
      status: "ACTIVE",
      passages: { some: { tokenOfTheMonthConsent: true, disputed: false,
        stories: { some: { hidden: false, authorRole: { in: ["ORIGIN", "RECEIVER"] } } } } },
    }
    ```
    The story condition must sit **inside** the passage condition.
  - `poolWithoutPrevious(ids: string[], previousId: string | null): string[]` (pure): drops `previousId` unless it is the only id.
  - `randomPick(ids: string[]): string`: `ids[randomInt(ids.length)]` (`node:crypto`).
  - `type DrawResult = { status: "drawn"; tokenId: string } | { status: "exists" } | { status: "none" }`.
  - `drawTokenOfTheMonth(now: Date, deps?: { findEligible?: () => Promise<string[]>; pick?: (ids: string[]) => string }): Promise<DrawResult>`, in this order:
    1. `month = parisMonth(now)`; a row for `monthStartDate(month)` → `exists`;
    2. no eligible id → `none`, and nothing is written;
    3. the pool is `poolWithoutPrevious(ids, <previous month's tokenId or null>)`;
    4. `create`; P2002 → `exists`.
  - `getTokenOfTheMonthId(now: Date): Promise<string | null>`: the `tokenId` of the row for `parisMonth(now)`, or null. **Never** an earlier month.
- `JOBS` gains:
  ```ts
  { name: "token-of-the-month", slot: { hour: 0, minute: 5 }, run: async (now) => { … } }
  ```
  It calls `drawTokenOfTheMonth(now)` and logs `[month] drawn for <YYYY-MM>` or `[month] no eligible token for <YYYY-MM>`. The log never holds the code.

- [ ] **Step 1: Tests**
  - `paris-date.test.ts`:
    - `parisMonth(new Date("2027-01-31T23:30:00Z"))` → `"2027-02"`;
    - `parisMonth(new Date("2026-12-14T10:00:00Z"))` → `"2026-12"`;
    - `previousMonth("2027-01")` → `"2026-12"`;
    - `monthStartDate("2027-02").toISOString()` → `"2027-02-01T00:00:00.000Z"`.
  - `token-of-the-month.test.ts` (db). Salt, own batch. The test month is ``${2200 + randomInt(700)}-${pad(1 + randomInt(11))}`` (never December, so the next month stays in the same year), and `now` = the 15th at 12:00Z. Tokens:
    - A: eligible (consent, receiver story visible);
    - B: no consent;
    - C: consent, disputed;
    - D: consent, receiver story hidden;
    - E: eligible (origin with consent);
    - F: consent, receiver story hidden, giver story visible.

    Cases:
    - `findEligibleTokenIds()` contains A and E, and none of B, C, D, F.
    - `drawTokenOfTheMonth(now, { pick: (ids) => (ids.includes(A) ? A : ids[0]) })` → `{ status: "drawn", tokenId: A }`, and `getTokenOfTheMonthId(now)` → A.
    - A second call → `{ status: "exists" }`, `pick` is not called, and the row is unchanged.
    - For the next month (`now` + 1 month): `pick` gets a list without A that contains E.
    - Two concurrent draws for a fresh salted month → sorted statuses `["drawn", "exists"]`, and one row.
    - `drawTokenOfTheMonth(now3, { findEligible: async () => [] })` → `{ status: "none" }`, and `getTokenOfTheMonthId(now3)` → null.
    - `getTokenOfTheMonthId` for the month after a drawn one (no row) → null.
    - `poolWithoutPrevious(["a", "b"], "a")` → `["b"]`; `(["a"], "a")` → `["a"]`; `(["a"], null)` → `["a"]`.
  - `start.test.ts`: every job of `JOBS` passes `assertValidSlot`, and `JOBS` has a `token-of-the-month` job at 00:05 with no `dayOfMonth`.
- [ ] **Step 2:** RED: `npx vitest run src/lib/paris-date.test.ts src/server/token-of-the-month.test.ts src/server/scheduler`.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** GREEN, plus `npm run typecheck`.
- [ ] **Step 5: Commit** `feat: draw the token of the month in a daily idempotent job`

### Task 2: Public view of the token of the month

**Files:**
- Create:
  - `src/lib/month-view-types.ts`;
  - `src/server/token-of-the-month-view.ts` (+ db test).
- Modify:
  - `src/server/token-view.ts`: export the passage comparator as `comparePassages`, used by both views;
  - `src/lib/history-split.ts`: generic.

**Interfaces:**
- Consumes: `getTokenOfTheMonthId`, `parisMonth` (Task 1); `displayNameOf`.
- Produces (`month-view-types.ts`):
  ```ts
  export type MonthStory = { id: string; text: string; language: Locale; editedAt: string | null };
  export type MonthPassage = {
    id: string; type: PassageType; date: string /* YYYY-MM-DD */; city: string; disputed: boolean;
    /** Null unless the passage is shared (R7). */
    shared: { name: DisplayName; role: "ORIGIN" | "RECEIVER"; story: MonthStory } | null;
  };
  export type TokenOfTheMonthView = {
    month: string; // YYYY-MM
    passages: MonthPassage[]; // newest first, ORIGIN last (comparePassages)
    points: { lat: number; lng: number; label: string }[]; // chronological, rounded to 2 decimals
    goodDeeds: number; cities: number; startCity: string; currentCity: string;
  };
  ```
  There is no `code` field anywhere. The counts follow `summarize`:
  - `goodDeeds` leaves out the ORIGIN;
  - `cities` counts distinct labels, the origin included;
  - `startCity` is the origin, or else the oldest passage; `currentCity` is the latest.
- `getTokenOfTheMonthView(now: Date): Promise<TokenOfTheMonthView | null>`:
  - it returns null when there is no row for `parisMonth(now)`;
  - the first query selects passages with `receiver { pseudonym, pseudonymMasked }`, `disputed`, `tokenOfTheMonthConsent` and `stories { id, authorRole, hidden }`, **without `text`**;
  - a second query loads `text`, `language` and `editedAt` for the ids of the shared stories only.
- `splitHistory<T extends { type: PassageType }>(passages: T[]): { recent: T[]; older: T[]; origin: T | null }`, with the same behaviour as today.

- [ ] **Step 1: Tests** (`token-of-the-month-view.test.ts`, db, salted month ≥ 2200, a `TokenOfTheMonth` row inserted directly)
  - Token passages, oldest first:
    - P0: ORIGIN in Mulhouse (47.7508, 7.3359), consent, story « ORIG-<salt> », receiver « Julien »;
    - P1: Colmar, consent, receiver « Nadia », receiver story « SHARED-<salt> », giver story « GIVER-<salt> »;
    - P2: Colmar, no consent, receiver « Leo<salt> », story « PRIVATE-<salt> »;
    - P3: Sélestat, consent, receiver « Sara<salt> », story hidden « HIDDEN-<salt> »;
    - P4: Strasbourg, consent, disputed, receiver « Max<salt> », story « DISPUTED-<salt> »;
    - P5: Strasbourg, consent, receiver pseudonym « Bad<salt> » masked, story « MASKED-<salt> ».
  - `getTokenOfTheMonthView(now)`:
    - `passages.map(p => p.id)` is P5, P4, P3, P2, P1, P0;
    - P1 `shared` = `{ name: "Nadia", role: "RECEIVER", story: { text: "SHARED-<salt>" } }`;
    - P0 `shared.role` is `"ORIGIN"`;
    - P5 `shared.name` is `{ masked: true }`;
    - P2, P3 and P4 have `shared: null`, and P4 has `disputed: true`;
    - `goodDeeds` 5, `cities` 4, `startCity` « Mulhouse », `currentCity` « Strasbourg »;
    - `points[0]` is `{ lat: 47.75, lng: 7.34, label: "Mulhouse" }`;
    - `JSON.stringify(view)` contains none of: `PRIVATE-`, `HIDDEN-`, `DISPUTED-`, `GIVER-`, `Leo<salt>`, `Sara<salt>`, `Max<salt>`, `Bad<salt>`, the token code.
  - A month with no row → null. A row only for the **previous** month → null.
  - A token with one ORIGIN passage → `goodDeeds` 0 and `startCity === currentCity`.
- [ ] **Step 2:** RED: `npx vitest run src/server/token-of-the-month-view.test.ts src/lib/history-split`. (`history-split` has no test file: `src/components/token/history.test.tsx` covers it; run it too.)
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** GREEN: `npx vitest run src/server src/components/token`, plus `npm run typecheck`.
- [ ] **Step 5: Commit** `feat: build the public view of the token of the month`

### Task 3: Token of the month page, home block and e2e seed

**Files:**
- Create:
  - `src/components/month/month-badge.tsx`;
  - `src/components/month/month-history.tsx` (+ test);
  - `src/components/month/month-home-block.tsx` (+ test);
  - `src/components/month/journey-sketch.tsx`;
  - `src/app/(main)/token-of-the-month/page.tsx`.
- Modify:
  - `src/lib/mini-journey.ts` (+ test);
  - `src/app/(main)/page.tsx`: async, renders the block;
  - `e2e/fixtures/seed.ts`;
  - `messages/*.json`.

**Interfaces:**
- Consumes: `getTokenOfTheMonthView`, `TokenOfTheMonthView`, `MonthPassage` (Task 2); `ReportButton`, `HistoryCollapse`, `JourneyMapLazy`; `splitHistory` (generic).
- Produces:
  - `journeySketch(points: { lat: number; lng: number }[], width: number, height: number, pad: number): { d: string; dots: { x: number; y: number }[] } | null`. It uses the same projection as `miniJourney`, fitted to a rectangle. `miniJourney` keeps its signature.
  - `JourneySketch({ points, ariaLabel })`: SVG `width="100%"` with `viewBox="0 0 350 170"` and `role="img"`, in the style of the Accueil mockup:
    - background `#F0E6E1`, radius 24;
    - a dashed `#A13923` path;
    - start dot `#396850` r 7, middle dots `#57423D` r 5, end dot `#A13923` r 8 with a 15 px halo at 0.15 opacity.
  - `MonthBadge({ month, withYear }: { month: string; withYear: boolean })`: the mockup pill (`#FFDDBA` / `#673D00`, 12 px bold, `uppercase`, tracking 0.06em). The text is `month.badge` with `{month}`, formatted `{ month: "long", year?: "numeric", timeZone: "UTC" }`.
  - `MonthHistory({ passages, loggedIn }: { passages: MonthPassage[]; loggedIn: boolean })`: h2 `token.history.title` (« Son voyage »), then `splitHistory` (4 recent, the others in `HistoryCollapse` with `token.history.showPrevious`, origin last). Cards follow `JetonDuMois.dc.html`:
    - **shared**: white card with name (`token.masked` / `token.anonymous` by `nameKind`), date · city, `token.history.quote`, the edited note, and `ReportButton storyId authorRole={shared.role} loggedIn`. The origin uses the sage card with the « Point de départ » pill and `tone="origin"`.
    - **neutral**: a `bg-soft` card with the serif 18 px title `month.neutral` (origin: `month.neutralOrigin` plus the « Point de départ » pill), and the date in italic below. A disputed passage adds the « Passage contesté » pill.
    - The date format is `{ day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }`.
  - `MonthHomeBlock({ view }: { view: TokenOfTheMonthView })`: the mockup section:
    - `MonthBadge withYear={false}`;
    - h2 `month.homeTitle` (`route` = `month.route`, or `month.routeSameCity` when `startCity === currentCity`);
    - `JourneySketch` with `month.homeMapAria`;
    - the **2 most recent shared** passages as cards (name, date `{ day, month: "short" }` · city, quote; no « Signaler », as in the mockup);
    - the link `month.seeAll` → `/token-of-the-month` (soft pill, 52 px).
  - Page `/token-of-the-month`:
    - `metadata`: `title` from `month.title`, `robots: { index: false }`; `export const dynamic = "force-dynamic"`;
    - with a view: centred header (`MonthBadge withYear`, h1 = route, `<p>` `month.summary`), then `JourneyMapLazy` (points, `token.map.aria` with the chronological city list, `token.map.attribution`), then `MonthHistory`;
    - without a view: h1 `month.title`, `<p>` `month.empty`, and a soft button `month.backHome` → `/`.
  - Home: `const view = await getTokenOfTheMonthView(new Date())`. The block goes after « Comment ça marche ? » and before the tagline, only when `view` is not null.
  - Seed:
    - `export const MONTH_CODE = "E2EA-MOIS-9999"`: a new token with the same `STEPS`. Holder browser tokens use the prefix `e2e-mois-` so they do not collide with VOYAGE's.
    - Consent is true for the steps by index: 0 (Julien, origin), 1 (Nadia), 4 (Sara, hidden story) and 6 (Camille). It is false for 2 (Léo), 3 (Thomas) and 5 (Hugo).
    - Then, in SQL:
      ```sql
      DELETE FROM tokens_of_the_month WHERE month = date_trunc('month', now() AT TIME ZONE 'Europe/Paris')::date;
      INSERT INTO tokens_of_the_month (id, token_id, month) VALUES ($1, $2, date_trunc('month', now() AT TIME ZONE 'Europe/Paris')::date);
      ```
    - `clean()` first runs `DELETE FROM tokens_of_the_month WHERE token_id IN (<e2e tokens>)`.
- Copy (FR / EN), `month.*`:
  - `title` « Jeton du mois » / « Token of the month »
  - `badge` « Jeton du mois · {month} » / « Token of the month · {month} »
  - `route` « De {start} à {end} » / « From {start} to {end} »
  - `routeSameCity` « À {city} » / « In {city} »
  - `summary` « {goodDeeds, plural, one {# bonne action} other {# bonnes actions}} · {cities, plural, one {# ville} other {# villes}} » / « {goodDeeds, plural, one {# good deed} other {# good deeds}} · {cities, plural, one {# city} other {# cities}} »
  - `homeTitle` « {route}, {goodDeeds, plural, one {# bonne action} other {# bonnes actions}} » / « {route}, {goodDeeds, plural, one {# good deed} other {# good deeds}} »
  - `homeMapAria` « Carte du voyage du jeton du mois, de {start} à {end} » / « Map of the token of the month’s journey, from {start} to {end} »
  - `neutral` « Une bonne action à {city} » / « A good deed in {city} »
  - `neutralOrigin` « Une chaîne lancée à {city} » / « A chain started in {city} »
  - `seeAll` « Voir tout son voyage » / « See its whole journey »
  - `empty` « Pas de jeton du mois pour l’instant. » / « No token of the month yet. »
  - `backHome` « Retour à l’accueil » / « Back to home »

- [ ] **Step 1: Tests** (component tests with `fr.json`, as in `history.test.tsx`; `ReportButton` renders as is)
  - `mini-journey.test.ts`: `journeySketch` of 3 points fits inside `[pad, width - pad] × [pad, height - pad]` and returns 3 dots; one point → `d === ""`; `[]` → null.
  - `month-history.test.tsx`, with 7 passages (origin shared, 6 others, the newest shared):
    - the shared card shows its name, « « text » » and a « Signaler » button;
    - a neutral passage in Colmar on 2026-03-12 shows « Une bonne action à Colmar » and « 12 mars 2026 »;
    - a disputed one shows « Passage contesté »;
    - a non-shared origin shows « Une chaîne lancée à Mulhouse » and « Point de départ »;
    - « Voir les 2 passages précédents » is there;
    - a masked shared name shows « Pseudo masqué ».
  - `month-home-block.test.tsx`:
    - with start Mulhouse, end Strasbourg and 6 good deeds → h2 « De Mulhouse à Strasbourg, 6 bonnes actions »;
    - same city → « À Mulhouse, 6 bonnes actions »;
    - 3 shared passages → exactly 2 quotes, the 2 most recent;
    - the link « Voir tout son voyage » has `href="/token-of-the-month"`;
    - the badge text matches `/Jeton du mois · décembre/i` for month `2026-12`;
    - no « Signaler ».
- [ ] **Step 2:** RED: `npx vitest run src/components/month src/lib/mini-journey.test.ts`.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** GREEN, plus `npm run typecheck` and `npm test`. Then check the pages and the seed:
  1. `npx playwright test e2e/navigation.spec.ts e2e/token-page.spec.ts` stays green with the new seed.
  2. `npm run build && npm run start:standalone`.
  3. Open `/` and `/token-of-the-month` at 390 px: the block and the page render, and `E2EA-MOIS-9999` appears in neither page's HTML.
- [ ] **Step 5: Commit** `feat: add the token of the month page and home block`

### Task 4: Legal pages, footer and contact

**Files:**
- Create:
  - `src/legal/types.ts`, `src/legal/fr.ts`, `src/legal/en.ts`, `src/legal/index.ts`, `src/legal/legal.test.ts`;
  - `src/server/legal-facts.ts` (+ test);
  - `src/components/legal/legal-page.tsx`;
  - `src/components/layout/site-footer.tsx` (+ test);
  - `src/app/(main)/legal/page.tsx`, `src/app/(main)/privacy/page.tsx`.
- Modify:
  - `src/app/(main)/terms/page.tsx` (replaces the stub);
  - `src/app/(main)/page.tsx` (footer);
  - `src/lib/device-cookie.ts`: export `DEVICE_COOKIE_MAX_AGE = 365 * 24 * 3600`, which `src/proxy.ts` uses instead of its local constant;
  - `src/i18n/config.ts`: export `LOCALE_COOKIE_MAX_AGE = 365 * 24 * 3600`, used by `src/i18n/actions.ts`, `login/actions.ts` and `reset-password/actions.ts`;
  - `messages/*.json`: add `footer.*` and `legal.*`; remove `terms.title` and `common.comingSoon` once unused;
  - `.env.example`, `docker-compose.yml`, `docs/deploiement.md` (section « Pages légales et contact »).

**Interfaces:**
- Produces:
  - `types.ts`:
    - `type LegalKind = "legal" | "privacy" | "terms"`;
    - `type LegalBlock = { p: string } | { list: string[] }`;
    - `type LegalDoc = { title: string; updated: string /* YYYY-MM-DD */; sections: { id: string; heading: string; blocks: LegalBlock[] }[] }`;
    - `type LegalFacts = { publisher: string | null; address: string | null; host: string | null; contactEmail: string | null }`.
  - `index.ts`:
    - `TO_FILL: Record<Locale, string> = { fr: "[à compléter]", en: "[to be completed]" }`;
    - `LEGAL_UPDATED = "2026-12-14"`;
    - `REPO_URL = "https://github.com/frapuks/Iron-Ricochet"`;
    - `legalDoc(kind: LegalKind, locale: Locale, facts: LegalFacts): LegalDoc`.
  - `fr.ts` / `en.ts`: `Record<LegalKind, (f: LegalFacts) => LegalDoc>`. Each null fact renders `TO_FILL[locale]`. Durations are read from:
    - `DEVICE_COOKIE_MAX_AGE`, `HOLDER_COOKIE_MAX_AGE`, `SESSION_MAX_AGE`, `LOCALE_COOKIE_MAX_AGE` (shown in days);
    - `NOTIFICATION_RETENTION_DAYS`;
    - the email link lifetimes (1 h reset, 7 days verify, 24 h email change).
  - `legal-facts.ts`:
    - `isValidContactEmail(s: string): boolean` (`/^[^\s@]+@[^\s@]+\.[^\s@]+$/`);
    - `getContactEmail(env = process.env): string | null` (trimmed; empty or invalid → null);
    - `readLegalFacts(env = process.env): LegalFacts` (`LEGAL_PUBLISHER`, `LEGAL_ADDRESS`, `LEGAL_HOST` trimmed, empty → null, plus the contact).
  - `LegalPage({ kind, doc })` (server):
    - h1 = `doc.title`, then `legal.updated` with the formatted date;
    - each section is an h2 plus paragraphs and `<ul>` lists (16 px text, 48 px section gap per charte 11);
    - at the end, links to the two other pages (`legal.links.*`).
  - The pages read `readLegalFacts()` and `getLocale()` at request time (`dynamic = "force-dynamic"`). The `metadata` title is `doc.title`.
  - `SiteFooter({ contactEmail }: { contactEmail: string | null })`, from the Accueil mockup:
    - the italic serif tagline `home.tagline`;
    - links « Mentions légales » → `/legal` and « Confidentialité » → `/privacy`, 13 px, `#57423D`, underlined, with a 44 px hit area;
    - « Contact » → `mailto:<email>`, only when set.

    The home page renders it last, in place of the current tagline.
- **Required section ids** (same ids, same order, in FR and EN):
  - `legal`: `publisher`, `host`, `contact`, `moderation`, `source`, `maps`.
  - `privacy`: `controller`, `data`, `purposes`, `visibility`, `cookies`, `recipients`, `retention`, `rights`, `minors`, `security`.
  - `terms`: `purpose`, `access`, `accounts`, `content`, `token-of-the-month`, `moderation`, `tokens`, `notifications`, `liability`, `deletion`, `changes`, `law`.
- **Facts each page must state.** Plain sentences in tutoiement. The owner fills the placeholders.
  - Mentions légales:
    - publisher, a private person acting on a non-professional basis (spec 13), with name and address; director of publication = the publisher;
    - host (`LEGAL_HOST`);
    - contact;
    - moderation: « Signaler » on every story, target handling time **72 h** (spec 6.5);
    - source code under **AGPL-3.0** at `REPO_URL`;
    - maps: « © les contributeurs d’OpenStreetMap », data under ODbL, place search by Nominatim.
  - Confidentialité:
    - **controller** = the publisher, plus contact;
    - **data collected**:
      - account: email, password stored hashed, pseudonym, language, verification status;
      - without an account: pseudonym, plus a browser key (cookie);
      - passages: date, place (exact point or city; the point can be moved), consent;
      - stories and their earlier versions;
      - reports: email, explanation, link with the token, device identifier;
      - notifications, alert settings, push subscriptions;
      - anti-abuse counters (device identifier: lookup failures 1 h, login and email events ≤ 1 h);
      - the moderation log, which keeps the name shown at the time (`subjectName`) after an account deletion;
      - the app stores no IP address; the reverse proxy logs are `[à compléter]`;
    - **purposes and legal bases**: running the service (CGU), consent (token of the month, push), legitimate interest (anti-abuse, moderation, security);
    - **visibility** (spec 6.1): holders and people who scan see the history. The token of the month shows only consented passages; the others show only « une bonne action à <ville> » and the date. Giver versions are never published there;
    - **cookies**: the four names, purposes and durations of R18; strictly necessary, so no consent banner; no tracking, ads or analytics;
    - **recipients and third parties**:
      - OpenStreetMap tile servers (OSMF): the browser loads the map tiles, so the IP address is sent;
      - Nominatim (OSMF): the searched text and the position rounded to 3 decimals go through our server, never the IP;
      - the email provider `[à compléter]`;
      - push services: **Google** (Chrome, Android), **Mozilla** (Firefox), **Microsoft** (Edge, Windows), **Apple** (Safari, iPhone). They receive an encrypted notification and the subscription address; some are outside the EU;
      - the host;
    - **retention**:
      - account until deletion;
      - sessions 90 days after the last visit;
      - email links 1 h / 7 days / 24 h, then purged 24 h after use;
      - notifications 365 days;
      - anti-abuse counters ≤ 1 h;
      - cookies as listed;
      - reports `[à compléter]`; moderation log, `subjectName` included, `[à compléter]`; backups `[à compléter]`;
      - passages stay in the chain (a deleted account becomes « Un détenteur anonyme »);
    - **rights** (access, rectification, erasure, objection, restriction, portability):
      - from Mon compte: « Télécharger mes données », editing the pseudonym, email and stories, « Supprimer mon compte » with its two choices;
      - « Signaler → Ce récit me concerne » hides at once;
      - without an account: write to the contact;
      - complaint to the CNIL (cnil.fr);
    - **minors**: from 15 years old, or with a parent’s consent;
    - **security**: HTTPS, hashed passwords, `httpOnly` cookies.
  - CGU:
    - free service, nothing to win;
    - access from 15 years old or with parental consent;
    - one account per person;
    - content:
      - the author is responsible for what they write;
      - no personal information about others without their consent; nothing illegal;
      - the story is shown to holders and to people who scan the token, and on the token of the month page only with consent;
      - stories are not translated;
    - moderation (report reasons, immediate hiding for « Ce récit me concerne », 3 reports for « Contenu inapproprié », admin actions, 72 h);
    - the physical token: whoever holds it can claim it; abusive claims are marked « contesté »;
    - notifications are off by default;
    - liability: the service is provided as is, with no availability promise (self-hosted);
    - account deletion and its two choices;
    - changes to the CGU;
    - French law.
- Copy (FR / EN):
  - `footer.legal` « Mentions légales » / « Legal notice »; `footer.privacy` « Confidentialité » / « Privacy »; `footer.contact` « Contact » / « Contact »;
  - `legal.updated` « Dernière mise à jour : {date} » / « Last updated: {date} »;
  - `legal.links.legal` « Mentions légales » / « Legal notice »; `legal.links.privacy` « Politique de confidentialité » / « Privacy policy »; `legal.links.terms` « Conditions générales d’utilisation » / « Terms of use ».
  - The doc titles are the same three as `legal.links.*`.
- Env (`.env.example`, empty), with a comment saying they are shown on the legal pages and stay out of git:
  - `CONTACT_EMAIL=`
  - `LEGAL_PUBLISHER=`
  - `LEGAL_ADDRESS=`
  - `LEGAL_HOST=`

- [ ] **Step 1: Tests**
  - `legal.test.ts`, with `facts = { publisher: null, address: null, host: null, contactEmail: null }`:
    - for each kind, the FR and EN section ids are equal and in the required order;
    - `flat(doc)` = every heading, paragraph and list item joined. In both locales, `flat(privacy)` contains `ricochet_device`, `ricochet_holder`, `ricochet_session`, `NEXT_LOCALE`, `365`, `400`, `90`, `OpenStreetMap`, `Nominatim`, `Google`, `Mozilla`, `Microsoft`, `Apple` and `15`;
    - FR privacy contains « journal de modération »;
    - FR `flat(legal)` contains `[à compléter]`, `72` and `AGPL`; EN contains `[to be completed]`;
    - no doc in either locale contains `null` or `undefined`;
    - with `contactEmail: "bonjour@ricochet.test"`, legal and privacy contain it, in both locales.
  - `legal-facts.test.ts`:
    - `getContactEmail({ CONTACT_EMAIL: " a@b.fr " })` → `"a@b.fr"`; `"nope"` → null; `""` → null;
    - `readLegalFacts({ LEGAL_PUBLISHER: "  " })` gives `publisher: null`.
  - `site-footer.test.tsx`:
    - `contactEmail: null` → links « Mentions légales » (`/legal`) and « Confidentialité » (`/privacy`), and no « Contact »;
    - with an email → « Contact » has `href="mailto:bonjour@ricochet.test"`.
- [ ] **Step 2:** RED: `npx vitest run src/legal src/server/legal-facts.test.ts src/components/layout`.
- [ ] **Step 3:** Implement. Write the FR text first, then the EN translation section by section.
- [ ] **Step 4:** GREEN: `npm test`, `npm run typecheck`, `npm run lint`. Then `npm run build && npm run start:standalone`: `/legal`, `/privacy` and `/terms` answer 200 and show `[à compléter]`, and the home footer links work.
- [ ] **Step 5: Commit** `feat: add the legal pages, the home footer and the contact address`

### Task 5: Account data rights — complete export, deletion retry

**Files:**
- Modify:
  - `src/server/profile.ts` (+ test);
  - `src/app/(main)/account/actions.ts` (+ test);
  - `src/app/(main)/account/delete-account.tsx`;
  - `messages/*.json`.

**Interfaces:**
- `AccountExport` changes:
  - `profile.pseudonym` is the stored value **even when masked**. `pseudonymMasked` stays.
  - `passages[].pseudonym` holds the raw value on the user's side, with `pseudonymMasked` beside it.
  - New `notifications: { type: string; read: boolean; createdAt: string }[]`, oldest first.
  - New `pushDevices: { service: string; createdAt: string }[]`, where `service = new URL(endpoint).hostname`. Never the keys or the full endpoint.
  - New `reports: { reason: string; explanation: string; status: string; email: string; createdAt: string }[]`, the reports where `reporterUserId` is the user.
- `deleteAccountAction` returns `{ error: "busy" }` when `deleteAccountWithPassword` throws an error that matches `isBusyError`. Other errors still throw. `DeleteAccount` shows the new copy for `busy`.
- Copy: the delete error `busy` (next to the existing delete errors) « La suppression n’a pas pu aboutir. Réessaie dans un instant. » / « The deletion could not go through. Try again in a moment. »

- [ ] **Step 1: Tests**
  - `profile.test.ts` (extended): a user with a masked pseudonym « Bad<salt> », 1 notification, 1 push device at `https://fcm.googleapis.com/fcm/send/<salt>` and 1 filed report:
    - `profile.pseudonym` is « Bad<salt> », with `pseudonymMasked: true`;
    - `notifications` has length 1 with its `type`;
    - `pushDevices` is `[{ service: "fcm.googleapis.com", createdAt }]`, and `JSON.stringify(export)` holds neither `/fcm/send/` nor the `p256dh` value;
    - `reports[0].explanation` is the filed text.
  - Update the existing assertion that expected `pseudonym: null` for a masked holder.
  - `account/actions.test.ts`: with `deleteAccountWithPassword` mocked to reject with a busy error (built like `busy-error.test.ts`), the result is `{ error: "busy" }` and `endSession` is not called.
- [ ] **Step 2:** RED: `npx vitest run src/server/profile.test.ts "src/app/(main)/account"`.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** GREEN, plus `npm run typecheck`.
- [ ] **Step 5: Commit** `feat: complete the account export and let a busy deletion be retried`

### Task 6: Launch hardening — startup check, places limit, headers, robots

**Files:**
- Create:
  - `src/server/startup-config.ts` (+ test);
  - `src/server/places-limit.ts` (+ test);
  - `src/app/robots.ts` (+ test);
  - `src/next-config.test.ts` (imports `../next.config`; tests outside `src/` are not collected).
- Modify:
  - `src/instrumentation.ts` (+ test);
  - `src/app/api/places/search/route.ts` and `reverse/route.ts` (+ tests);
  - `next.config.ts`;
  - `docs/deploiement.md`.

**Interfaces:**
- `checkStartupConfig(env: NodeJS.ProcessEnv): { errors: string[]; warnings: string[] }`, per R19. The messages name the variable and never its value. Examples: `"SMTP_FROM is required when SMTP_HOST is set"`, `"CONTACT_EMAIL is not a valid email address"`.
- `register()`: after the runtime and build-phase guards, and **before** the scheduler guard (it also runs with `SCHEDULER_DISABLED=1`):
  1. it logs each warning with `console.warn("[config] …")`;
  2. when there are errors, it logs each with `console.error("[config] …")` and throws `new Error("Invalid configuration")`.
- Places limiter:
  - `PLACES_DEVICE_LIMIT = 30`, `PLACES_WINDOW_MS = 60_000`.
  - `takePlacesSlot(deviceId: string | null, now?: number): boolean`: a sliding window per key (`deviceId ?? "anonymous"`) on a `globalThis` map. Expired timestamps are dropped on access. Past 10 000 keys, the oldest key is dropped.
  - `__resetPlacesLimitForTests(): void`.
- Both places routes call `takePlacesSlot(await getDeviceId())` after the input checks and before the lookup. A refusal answers 429 `{ error: "rate_limited" }` with `Cache-Control: no-store` and `Retry-After: 60`.
- `next.config.ts` `headers()` adds `{ source: "/:path*", headers: [...] }` with the R21 headers, and keeps the `/sw.js` entry.
- `robots(): MetadataRoute.Robots` → `{ rules: { userAgent: "*", allow: "/", disallow: [the R11 list] } }`.
- `docs/deploiement.md`:
  - in « Limiter les requêtes par IP », one line on the app's own per-device limit on `/api/places/*`;
  - in « Démarrer », a line saying the app refuses to start on an invalid configuration, and that the log says which variable.

- [ ] **Step 1: Tests**
  - `startup-config.test.ts`:
    - `{ SMTP_HOST: "smtp.x" }` → one error mentioning `SMTP_FROM`;
    - adding `SMTP_FROM` → no error;
    - `{ CONTACT_EMAIL: "nope" }` → one error;
    - `{ NODE_ENV: "production", APP_URL: "https://r.fr", SMTP_HOST: "s", SMTP_FROM: "f" }` → no error and no warning;
    - production without `APP_URL` → an error;
    - `{ VAPID_PUBLIC_KEY: "x" }` → one warning;
    - production without `SMTP_HOST` → one warning;
    - no message contains the value `"nope"`.
  - `instrumentation.test.ts` (extended): with `NEXT_RUNTIME=nodejs`, `SCHEDULER_DISABLED=1` and `SMTP_HOST` set without `SMTP_FROM`, `register()` rejects with « Invalid configuration ».
  - `places-limit.test.ts`:
    - 30 calls for `"d1"` at t=0 → true; the 31st → false;
    - `"d2"` → true;
    - `"d1"` at t=60 001 → true;
    - `null` and `null` share one bucket.
  - The route tests (mock `getDeviceId` and `takePlacesSlot`): refused → status 429, `Retry-After: 60`, and the lookup is not called.
  - `robots.test.ts`: `disallow` contains `/j/` and `/admin`, and `allow` is `/`.
  - `src/next-config.test.ts`: `await nextConfig.headers()` has a `/:path*` entry with `X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY`, and still has the `/sw.js` entry.
- [ ] **Step 2:** RED: `npx vitest run src/server/startup-config.test.ts src/server/places-limit.test.ts src/instrumentation.test.ts src/app/api/places src/app/robots.test.ts src/next-config.test.ts`.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** GREEN, plus `npm run typecheck`. Then check the real server:
  1. `npm run build`, then start with `SMTP_HOST=smtp.invalid` and `SMTP_FROM` unset (`npm run start:standalone`). The process must exit non-zero within a few seconds and log `[config] SMTP_FROM is required…`.
  2. If Next only logs the thrown error and keeps serving, replace the `throw` with `process.exitCode = 1; process.exit(1)` after the logs. Record the observed behaviour in the task report.
  3. With a valid env, `curl -sI http://127.0.0.1:3000/` shows `x-content-type-options: nosniff`, and `/robots.txt` answers 200.
- [ ] **Step 5: Commit** `fix: harden the launch configuration, place lookups and response headers`

### Task 7: Accessibility fixes from earlier lots

**Files:**
- Modify:
  - `src/components/token/journey-map.tsx`, `src/components/token/journey-map-lazy.tsx`;
  - `src/components/token/history-collapse.tsx` (+ new `history-collapse.test.tsx`);
  - `src/components/token/token-header.tsx` (+ new `token-header.test.tsx`);
  - `src/app/(main)/unsubscribe/[key]/page.tsx`;
  - `src/components/submit-hint.tsx` (+ test);
  - `src/app/admin/tokens/batch-form.tsx`, `src/app/admin/tokens/search-form.tsx` (+ existing tests);
  - `messages/*.json`.
- Delete: `src/components/token/tooltip-content.ts` and its test, which become unused.

**Interfaces:**
- `journey-map.tsx` exports `STATIC_MAP_OPTIONS`, built with `L.map(el, STATIC_MAP_OPTIONS)`:
  ```ts
  { dragging: false, touchZoom: false, doubleClickZoom: false, scrollWheelZoom: false,
    boxZoom: false, keyboard: false, zoomControl: false, attributionControl: false }
  ```
  - Markers are created with `interactive: false`, and there are no tooltips.
  - The component returns a `relative` wrapper with two children:
    - the map `div` (`role="img"`, `aria-label`, not focusable);
    - a sibling `<a href="https://www.openstreetmap.org/copyright">© {attribution}</a>`, positioned bottom-right over the map: 11 px, `#57423D` on `rgba(255,255,255,0.85)`, radius 8, 2 px × 6 px padding.
  - The lazy placeholder keeps its height.
- `HistoryCollapse`:
  - the button gets `aria-expanded="false"`;
  - on click, the children render inside `<div tabIndex={-1} ref={…} className="outline-none">`, which receives focus right after the render.
- `TokenHeader variant="plain"` renders `<h1 className="sr-only">{t("plainTitle", { code })}</h1>`. Copy: `token.plainTitle` « Jeton {code} » / « Token {code} ».
- Unsubscribe page: in the invalid state, `unsubscribe.invalid` becomes the h1 (same classes as the title h1). In the done state, `unsubscribe.done` becomes the h1.
- `SubmitHint({ id, children }: { id?: string; children?: React.ReactNode })` puts `id` on the `<p>`.
  - The admin batch form: both inputs get `aria-describedby="batch-hint"`, and the hint gets `id="batch-hint"`.
  - The admin search form: the same with `id="token-search-hint"`.
  - `aria-invalid` is unchanged.

- [ ] **Step 1: Tests**
  - `history-collapse.test.tsx`:
    - the button has `aria-expanded="false"`;
    - after a click, the button is gone, the child text is visible, and `document.activeElement` is the wrapper that contains it.
  - `token-header.test.tsx`: `variant="plain"` with code `ABCD-EFGH-JKMN` → `getByRole("heading", { level: 1, name: "Jeton ABCD-EFGH-JKMN" })`.
  - `submit-hint.test.tsx`: `id="x"` puts `id="x"` on the paragraph.
  - The batch form test: the name input has an accessible description equal to the hint text (`toHaveAccessibleDescription`) while the form is incomplete.
  - A `journey-map` test (no Leaflet render): `STATIC_MAP_OPTIONS` has `keyboard: false`, `zoomControl: false` and `dragging: false`.
- [ ] **Step 2:** RED: `npx vitest run src/components src/app/admin/tokens`.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** GREEN, plus `npm run typecheck` and `npx playwright test e2e/token-page.spec.ts` (the map still renders and the history still expands).
- [ ] **Step 5: Commit** `fix: make the journey map static and fix headings, focus and descriptions`

### Task 8: Automated accessibility check and mobile weight

**Files:**
- Create: `e2e/a11y.spec.ts`.
- Modify:
  - `package.json` (`@axe-core/playwright` in devDependencies);
  - whatever files the violations point to.

**Interfaces:**
- Consumes: the seed codes `VOYAGE_CODE`, `NEW_CODE` and `MONTH_CODE`; `E2E_USER` and `E2E_ADMIN`; the login helper pattern of `e2e/account.spec.ts`.
- `e2e/a11y.spec.ts`:
  - It defines `expectNoViolations(page)`:
    ```ts
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    ```
  - Before each scan, wait for `networkidle`. Wait for the map element on map pages.
  - Logged out:
    - `/`, `/token-of-the-month`, `/scan`, `/tokens`, `/notifications`, `/login`, `/login?mode=signup`;
    - `/legal`, `/privacy`, `/terms`;
    - `/j/${VOYAGE_CODE}` (unscanned), `/j/${VOYAGE_CODE}?scan=1`, `/j/${NEW_CODE}?scan=1`;
    - `/j/${NEW_CODE}/claim?scan=1` (pseudonym step);
    - the report sheet open on `/token-of-the-month` (after clicking the first « Signaler »).
  - Logged in as `E2E_USER`: `/account`, `/tokens`, `/notifications`.
  - Logged in as `E2E_ADMIN`: `/admin/reports`, `/admin/tokens`.
  - Mobile weight: on `/`, collect `page.on("request")` URLs until `networkidle`. None of them contains `tile.openstreetmap.org` (R9).

- [ ] **Step 1:** `npm install -D @axe-core/playwright`, then write `e2e/a11y.spec.ts`.
- [ ] **Step 2:** Run `npx playwright test e2e/a11y.spec.ts` and list every violation (rule id, page, selector) in the task report.
- [ ] **Step 3:** Fix each violation at its source:
  - Colour contrast: use palette colours (`#57423D` or darker for small text). Never put white text on `#D96248` or `#C25138`.
  - Missing names: add `aria-label` or visible labels.
  - List or landmark structure: fix the markup.
  - Third-party nodes only (Leaflet panes): `.exclude(selector)` with a comment naming the reason.
- [ ] **Step 4:** GREEN: `npx playwright test e2e/a11y.spec.ts`, then `npm test` and `npm run typecheck` (fixes may touch components with unit tests).
- [ ] **Step 5: Commit** `test: check accessibility with axe on the key pages`

### Task 9: End-to-end token of the month journey, docs and progress

**Files:**
- Create: `e2e/token-of-the-month.spec.ts`.
- Modify:
  - `docs/deploiement.md`:
    - « Planificateur »: replace the « Au lot 7 » line with the daily 00:05 job, which draws the token of the month as soon as the month has none and there is an eligible token;
    - a new section « Avant l’ouverture » (the checklist below);
  - `CLAUDE.md`.

**Interfaces:**
- Consumes: `MONTH_CODE` and `HIDDEN_TEXT` from the seed (Task 3).

- [ ] **Step 1: e2e `token-of-the-month.spec.ts`** (390×844, logged out)
  1. `/`, the « Jeton du mois » block:
     - the badge matches `/jeton du mois · /i`;
     - the heading is « De Mulhouse à Strasbourg, 6 bonnes actions »;
     - the quotes of Camille and Nadia are visible, and no other quote;
     - `page.content()` contains none of `E2EA-MOIS-9999`, `Hugo`, `Léo`, « Ça m’a pris dix minutes » / « Ça m'a pris dix minutes » (the seed text), « Elle avait l'air tellement dépitée » or `HIDDEN_TEXT`.
  2. Footer:
     - « Mentions légales » leads to `/legal` with the h1 « Mentions légales »;
     - back home, « Confidentialité » leads to `/privacy`, whose text contains `ricochet_device`.
  3. Back on `/`, « Voir tout son voyage » leads to `/token-of-the-month`:
     - h1 « De Mulhouse à Strasbourg »; text « 6 bonnes actions · 4 villes »;
     - a map element with `role="img"`;
     - Camille's card with her quote and a « Signaler » button;
     - « Une bonne action à Strasbourg » (Hugo's passage) and its date « 30 oct. 2026 »;
     - « Voir les 2 passages précédents »: a click reveals Nadia's quote and moves focus into the revealed list;
     - the origin card shows « Point de départ » and Julien's quote;
     - `page.content()` contains none of the strings from step 1 (the code included).
  4. « Signaler » on Camille's card opens the dialog « Signaler ce contenu », and it closes again.
  5. `/j/E2EA-MOIS-9999` without `scan` still shows only the scan prompt (the code stays private).
- [ ] **Step 2: Docs**
  - `docs/deploiement.md` « Avant l’ouverture », in this order:
    1. deploy on the Pi with HTTPS;
    2. set `APP_URL`, then `SMTP_*`, with a `SMTP_FROM` that **accepts replies** (the « email changé » mail says « réponds à cet email »);
    3. set `CONTACT_EMAIL`, `LEGAL_PUBLISHER`, `LEGAL_ADDRESS` and `LEGAL_HOST`;
    4. replace the remaining `[à compléter]` in `src/legal/fr.ts` and `src/legal/en.ts`: retention of reports, of the moderation log and of backups, and the email provider's name;
    5. generate the VAPID keys and test a real push;
    6. print one sheet and scan a QR code with a phone;
    7. promote an admin;
    8. choose the backup remote (`BACKUP_RCLONE_REMOTE`);
    9. set up the nginx `limit_req`;
    10. **test a few real tokens with people around you before opening** (spec 15);
    11. a token of the month appears only once a passage with consent exists (the next 00:05 run).
  - `CLAUDE.md`:
    - « 7. Finitions et lancement (textes légaux, jeton du mois, accessibilité) : **code terminé**, à ouvrir après le déploiement, les pages légales complétées et un test avec de vrais jetons dans l’entourage »;
    - under « Décisions prises »: the token of the month is drawn by a daily job as soon as the month has none, the code is never shown publicly, and the legal identity comes from env vars;
    - under « Décisions en attente »: add the retention of reports and of the moderation log to the existing retention item.
- [ ] **Step 3:** Everything green locally: `npm run lint && npm run typecheck && npm test && npm run test:e2e && npm run build`.
- [ ] **Step 4: Commit** `test: add the token of the month journey and update the launch docs`

**Lot done when:** the code side of spec 15 « Terminé quand » is met:
- `token-of-the-month.spec.ts` shows the public page and the home block with only the consented stories and no token code;
- the legal pages are reachable from the home page;
- `a11y.spec.ts` reports zero WCAG A/AA violations on the key pages.

Opening to the public remains the owner's step (« Avant l’ouverture »).

---

## Out of scope / left for later

Triage of the deferred list (`lot1-deferred-followups`). **Mandatory and planned:**
- the scheduler job idempotency for the draw (Task 1);
- the SMTP check (Task 6);
- the places limit (Task 6);
- every legal disclosure named there (Task 4);
- the a11y items: map, collapse focus, h1s, admin descriptions (Task 7).

**Cheap and planned:**
- nosniff and other headers (Task 6);
- the RGPD export gaps and the busy deletion (Task 5);
- the unsubscribe page h1s (Task 7).

Already done in Lot 6 (checked in `src/server/scheduler/`):
- stale-run reclaim (30 min);
- `finishedAt` outside the job `try`;
- cleanup errors logged;
- `dayOfMonth` ≤ 28;
- the timer-fire and admin-recap partial-failure tests.

Also already true: issuing an email link deletes the earlier unused link of the same type, so only one email change is ever pending.

Left for later, not launch-blocking:
- **Shared devices:**
  - logout keeps the browser recognised as a holder;
  - the device is re-saved on mount for another account;
  - the account block shows for an already-attached holder.
- **Auth residuals:**
  - the `requestEmailChange` timing;
  - `consumeEmailToken` before P2002;
  - an anonymous forgot request can use a victim's quota;
  - links consumed on GET;
  - `resetPassword` / `changePassword` not atomic.
- **Data loading:** `knownPseudonym` and `listMyTokens` load all passages.
- **Moderation edge cases:**
  - a restored story can be re-hidden by its open reports;
  - opposite lock order between `deleteUserByAdmin` and `decideReport`;
  - the identity claim limit is not serialised across tokens;
  - the cross-story race on report limits;
  - null-pseudonym PSEUDONYM records;
  - the disputed pill reuses the « Toi » style.
- **Push:**
  - VAPID key rotation;
  - P2002 on concurrent first alert toggles;
  - `renderEmail` inside the try of `confirmEmailChange`;
  - node-only helpers in `src/lib`;
  - the nav unread fetch when logged out;
  - the maskable icon in favicon links;
  - non-default ports on push hosts.
- **Small UX:**
  - the logout error line;
  - `PushSupportLine` shows when every card has push on.
- **Polish:**
  - the newest history dot in terracotta with a halo;
  - the Neuf illustration;
  - the « Chez toi depuis » chip;
  - hex colours → theme tokens;
  - FR apostrophes `'` vs `’` in older copy;
  - a 13 px link in the email HTML;
  - the blocked page answers 200 instead of 429.
- **Data:**
  - EXACT coordinates stored at full precision (the public page rounds them, R9);
  - the global purge of lookup failures could move to the scheduler.
- **Infra:**
  - CSP;
  - bump the CI action majors only if GitHub warns;
  - the Dockerfile `build` stage `FROM base`;
  - the admin recap double mail (R26).
- **Dependencies:** the pg « concurrent query » warning (Prisma's, do not bump pg).
- **Test hygiene** (all items in the list): TZ, ordering, fake timers, closed contexts, weak locators, sleeps, dated rows, `purge.test` global purge, and the others.
- **V2:**
  - the `queueSummary` target type;
  - claims on LOST/RETIRED tokens;
  - a consent box for giver versions on the token of the month.
