# Lot 3 : Réclamation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A token can be claimed without an account: « Lancer la chaîne » on a new token, « Je viens de recevoir ce jeton » after a scan, a pseudo remembered by the browser, the story form (text, date, place, consents), the confirmation with « À ton tour », and the giver's « Ajouter ma version ». At the end, a chain works from the first holder to the fifth passage without any account.

**Architecture:**
- **Browser identity.** A random secret browser key is kept in an httpOnly cookie `ricochet_holder`. Only its SHA-256 hash is stored in `Holder.browserToken`. Each claim creates a `Holder` row (pseudo + key hash), so the browser is recognized as the current or a former holder of a token.
- **Claim action.** Claims run in one server action and one database transaction that locks the token row, so concurrent claims stay ordered.
- **Places.** Places come from Nominatim through our own throttled server routes: the user's position never goes from the browser to a third party, and the 1 request per second policy is respected.
- **Token page.** It gains the viewer-aware states (Neuf, Scan, Actuel, Ancien).

**Tech Stack:** Next.js 16 App Router (server actions), Prisma 7 + PostgreSQL, next-intl, React Hook Form + Zod, Leaflet, Vitest, Playwright.

**Spec:** `docs/conception.md`, sections 4, 5.1, 5.3, 5.4, 5.5, 6.1, 6.2, 6.3, 14.1, 14.2, 14.3, 14.4 and 15 (Lot 3). Mockups: `docs/maquettes/Main.dc.html` (states neuf, scan, actuel, ancien), `Identification.dc.html`, `Recit.dc.html`, `Confirmation.dc.html`.

## Global Constraints

- All Lot 1 and Lot 2 constraints still hold:
  - Code and commits in English. UI in French and English, with **tutoiement** in French. No hard-coded UI text: every string lives in `messages/*.json`, and the parity test must pass.
  - Mobile first at 390 px, using the palette and shapes of `src/app/globals.css`.
  - No versioned secrets. npm only.
- Texts are copied **word for word** from the mockups wherever they exist: `Main.dc.html`, `Identification.dc.html`, `Recit.dc.html`, `Confirmation.dc.html`.
- « Je viens de recevoir ce jeton » appears **only** with `?scan=1`, and **never** for the current holder. « Lancer la chaîne » appears only on a token with no passage, and also only with `?scan=1`.
- A former holder may claim the token again, but only after a scan. There is no minimum delay between two passages.
- Story text: required, **3 to 1000 characters** after trimming, with a `n / 1000` counter. Date: today in **Europe/Paris** by default; never in the future, never before the previous passage's date. Place: required. Precision is « Point précis » (default) or « Ville seulement », and the point can always be moved. Token-of-the-month consent: unchecked by default. Age box « J'ai 15 ans ou plus, ou l'accord d'un parent. »: required.
- Submit buttons stay greyed out while the form is incomplete, with a `SubmitHint` saying what is missing, e.g. « Pour enregistrer : écris au moins 3 caractères et confirme ton âge. ».
- Input screens (identification, story, giver version) have **no navigation bar** and offer a back arrow. The confirmation page keeps the navigation bar.
- Nominatim: the base URL comes from env `NOMINATIM_URL`, default `https://nominatim.openstreetmap.org`. Allow at most 1 request per second **across the whole app**. Send a User-Agent `Ricochet (+<APP_URL>)`. Show the « © OpenStreetMap » attribution on every map.
- The browser key is never stored in clear: the database holds `sha256(key)` as hex.
- Not in this lot:
  - Account buttons « Me connecter » / « Créer un compte » and the account block of the confirmation (Lot 4).
  - « Modifier » (Lot 4).
  - « Signaler » (Lot 5).
  - Push/email alerts (Lot 6).

## Rulings (made before execution)

- **Account entry points are hidden until Lot 4.** Hidden: « Me connecter », « Créer un compte », the confirmation's « Suis son voyage » block, and « Crée un compte pour être prévenu des prochains passages ». They invite actions that do not exist yet. Cost if wrong: copy added back in Lot 4.
- **Pseudonym: 1 to 40 characters after trimming.** The spec gives no limit. Cost if wrong: a schema constant.
- **A browser recognized as a current or former holder sees the journey without `?scan=1`** (spec 6.1: « Détenteur actuel ou ancien : accès permanent »). Cost: none.
- **Holder cookie: `ricochet_holder`, 32 random bytes in base64url, max-age 400 days** (the browser cap), refreshed on each claim. It is Secure under the same rule as the device cookie. Cost if wrong: re-claim needed after 400 days of inactivity.
- **The claim route requires `?scan=1`.** Without it, it redirects to the token page. This is a deliberate UI gate, not a security boundary: spec 6.1 accepts that the QR URL is fixed. Cost: none.
- **Ordinal on the confirmation.** « C'est le {n}e passage » counts **all** passages including the origin, so the origin claim shows « 1er ». Cost if wrong: copy.
- **Places.** Labels come from Nominatim's `address.city ?? town ?? village ?? municipality ?? name`. « Ville seulement » stores the coordinates of the city's own Nominatim result, so the exact position is never stored. Cost if wrong: label quality.

## Review Focus

1. **Two people claim the same token at the same moment.** Both passages are recorded, one after the other. The second passage's giver is the first claimant, so there are never two passages with the same giver from a stale read. → Task 3 (concurrency test).
2. **Date edge cases.** At 23:30 in Paris on 31 Dec, the default date is still 31 Dec, not the UTC date. A date in the future, or before the previous passage, is refused by the server with a clear error even if the browser check is bypassed. → Task 3 (pure + db tests), Task 6.
3. **The current holder re-scans their own token.** There is no claim button. A direct visit to `/j/<code>/claim?scan=1` redirects to the token page, and the server action refuses with `currentHolder`. → Tasks 3, 4, 6.
4. **Geolocation refused, or Nominatim slow or down.** The user can still search for a city or place the point by hand. A failed lookup shows a clear message and keeps everything typed. Submit stays disabled until a place with a label exists. The server routes time out after 5 s, return 503 when their queue is full, and never exceed 1 req/s. → Tasks 2, 5.
5. **Forged, missing or malformed `ricochet_holder` cookie.** It is treated as a stranger, never matches another holder, and the raw key never reaches the database. → Task 1.

---

### Task 1: Browser holder identity

**Files:**
- Create: `src/lib/holder-key.ts` (+ test): pure helpers, no `next/headers`.
- Create: `src/server/holder-session.ts`.
- Create: `src/server/viewer.ts` (+ db test `src/server/viewer.test.ts`).
- Modify: `prisma/schema.prisma`: `Holder` gets `@@index([browserToken])`, plus a migration `holder_browser_token_index`.

**Interfaces:**
- Produces:
  - `HOLDER_COOKIE = "ricochet_holder"` and `HOLDER_COOKIE_MAX_AGE = 400 * 24 * 3600`.
  - `generateBrowserKey(): string`: 32 random bytes from `crypto.getRandomValues`, encoded as base64url, 43 characters.
  - `isValidBrowserKey(v: unknown): v is string`: matches `/^[A-Za-z0-9_-]{43}$/`.
  - `hashBrowserKey(key: string): Promise<string>`: SHA-256 hex via `crypto.subtle`.
  - `getBrowserKeyHash(): Promise<string | null>` (`holder-session.ts`): reads the cookie. Invalid or missing gives `null`.
  - `issueBrowserKey(): Promise<string>`: for server actions only. It reuses a valid cookie or creates one, (re)sets it with httpOnly, sameSite lax, path `/`, max-age `HOLDER_COOKIE_MAX_AGE` and `secure: shouldUseSecureCookie(process.env)`, then returns the hash.
  - `type Viewer = { isCurrentHolder: boolean; isFormerHolder: boolean; givenPassageIds: string[]; knownPseudonym: string | null }`.
  - `getViewer(tokenId: string, keyHash: string | null): Promise<Viewer>`. Fields:
    - Current holder: the receiver of the most recent passage (date desc, createdAt desc) has `browserToken === keyHash`.
    - Former holder: the hash received some other passage of the token and is not the current holder.
    - `givenPassageIds`: passages of this token whose `giver.browserToken === keyHash`.
    - `knownPseudonym`: the pseudonym of the most recently created Holder with this hash, on any token.
    - A `null` hash gives an all-false/empty viewer.

- [ ] **Step 1: Tests**
  - Unit tests (`src/lib/holder-key.test.ts`):
    - The generated key is valid and two keys differ.
    - `isValidBrowserKey` rejects `""`, 42 or 44 characters, and `+/=`.
    - `hashBrowserKey("abc")` equals `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`.
  - DB tests (`src/server/viewer.test.ts`), with a token having passages A→B→C (C current):
    - C's hash gives current.
    - A's hash gives former, with `givenPassageIds` = [passage A→B].
    - An unknown hash and `null` give all false.
    - `knownPseudonym` is the latest one.
- [ ] **Step 2:** RED. **Step 3:** implement and run the migration (`npx prisma migrate dev --name holder_browser_token_index`). **Step 4:** GREEN.
- [ ] **Step 5: Commit** `feat: add browser holder identity`

### Task 2: Places through Nominatim

**Files:**
- Create: `src/server/places.ts` (+ test `src/server/places.test.ts`, which mocks `fetch`).
- Create: `src/app/api/places/search/route.ts` and `src/app/api/places/reverse/route.ts`.
- Modify: `.env.example` (`NOMINATIM_URL`, commented), `docker-compose.yml` (pass `NOMINATIM_URL: ${NOMINATIM_URL:-}`).

**Interfaces:**
- Produces:
  - `type Place = { label: string; lat: number; lng: number }`.
  - `searchPlaces(query: string, locale: "fr" | "en"): Promise<Place[]>`: calls `GET {base}/search?format=jsonv2&addressdetails=1&limit=5&featureType=settlement&accept-language={locale}&q=...`. Results without a label are dropped; duplicate labels are removed.
  - `reversePlace(lat: number, lng: number, locale): Promise<Place | null>`: calls `GET {base}/reverse?format=jsonv2&addressdetails=1&zoom=10&lat&lng&accept-language`. The returned coordinates are those of the city result.
  - Label: `address.city ?? address.town ?? address.village ?? address.municipality ?? name`, trimmed, at most 120 characters.
  - Throttle: one process-wide queue, with ≥ 1000 ms between the starts of two upstream requests. At most 20 waiting requests; past that it throws `PlacesBusyError`. Timeout 5 s (AbortSignal); throws `PlacesUnavailableError`.
  - Cache: in-memory, 500 entries, keyed by `search:{locale}:{lowercased query}` or `reverse:{locale}:{lat.toFixed(3)},{lng.toFixed(3)}`. Successes only.
  - Upstream requests send the header `User-Agent: Ricochet (+${getAppUrl()})`.
  - Routes:
    - `GET /api/places/search?q=` with `q` trimmed to 2–100 characters, otherwise 400.
    - `GET /api/places/reverse?lat=&lng=` with finite numbers in range, otherwise 400.
    - Both read the locale from next-intl, return 200 JSON (`Place[]` or `Place | null`), 503 on busy or unavailable, and set `Cache-Control: no-store`.
  - Module-level state must be resettable for tests: export `__resetPlacesForTests()`.

- [ ] **Step 1: Tests (fake timers + fetch mock)**
  - Two calls start ≥ 1000 ms apart.
  - The 21st waiting call throws busy.
  - A timeout gives unavailable.
  - The label fallback order is respected.
  - Results without a label are dropped.
  - A cache hit makes no second fetch.
  - The URL holds `featureType=settlement`, `accept-language`, and the User-Agent header.
- [ ] **Step 2–4:** RED, implement, GREEN.
- [ ] **Step 5: Commit** `feat: add throttled place search and reverse geocoding`

### Task 3: Claim and giver story (domain)

**Files:**
- Create: `src/lib/paris-date.ts` (+ test).
- Create: `src/lib/story-input.ts` (+ test): the shared Zod schemas.
- Create: `src/server/claim.ts` (+ db test `src/server/claim.test.ts`).

**Interfaces:**
- Consumes: `getViewer`/hash (Task 1), `normalizeTokenCode`, Prisma.
- Produces:
  - `todayInParis(now?: Date): string`, which returns `YYYY-MM-DD` using `Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" })`.
  - `STORY_MIN = 3`, `STORY_MAX = 1000`, `PSEUDONYM_MAX = 40`.
  - `storyTextSchema`: `z.string().trim().min(3).max(1000)`. Messages are keys (`claim.errors.textTooShort`, …).
  - `claimInputSchema = z.object({ pseudonym: z.string().trim().min(1).max(40), text: storyTextSchema, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), precision: z.enum(["EXACT", "CITY"]), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), locationLabel: z.string().trim().min(1).max(120), consent: z.boolean(), ageConfirmed: z.literal(true) })`.
  - `claimToken(code: string, input: ClaimInput, keyHash: string, locale: "fr" | "en", now?: Date): Promise<{ ok: true; passageNumber: number } | { ok: false; reason: "notFound" | "currentHolder" | "dateInFuture" | "dateBeforePrevious" }>`. In one `db.$transaction(async (tx) => …)`:
    1. `SELECT id FROM tokens WHERE code = $1 FOR UPDATE` (raw SQL through `tx.$queryRaw`).
    2. Load the most recent passage with its receiver.
    3. Refuse `currentHolder` when `receiver.browserToken === keyHash`.
    4. Check the date: `date > todayInParis(now)` gives `dateInFuture`; a date before the last passage's date gives `dateBeforePrevious`.
    5. Create the `Holder` `{ pseudonym, browserToken: keyHash }`.
    6. Create the `Passage`:
       - with no previous passage: type `ORIGIN`, `giverId: null`, and the story role `ORIGIN`;
       - otherwise: type `GOOD_DEED`, `giverId` = the previous receiver, and the story role `RECEIVER`.
       - Passage fields: `date` from `YYYY-MM-DD` at UTC midnight, `lat`, `lng`, `locationPrecision`, `locationLabel`, `tokenOfTheMonthConsent: consent`.
    7. Create the `Story` `{ text, language: locale, authorId: holder.id }`.
    8. `passageNumber` = the count of the token's passages after insertion.
  - `addGiverStory(passageId: string, text: string, keyHash: string, locale): Promise<{ ok: true; code: string } | { ok: false; reason: "notFound" | "notGiver" | "alreadyExists" | "disputed" }>`. It accepts only when `passage.giver.browserToken === keyHash`. A unique violation on (passageId, authorRole) gives `alreadyExists`.

- [ ] **Step 1: Tests**
  - Pure:
    - `todayInParis(new Date("2026-12-31T23:30:00Z"))` gives `"2027-01-01"`.
    - `todayInParis(new Date("2026-12-31T22:30:00Z"))` gives `"2026-12-31"`.
    - `todayInParis(new Date("2026-07-14T21:59:00Z"))` gives `"2026-07-14"`.
    - The schema refuses `"  ab "`, 1001 characters, a pseudo of 41 characters, `ageConfirmed: false` and `lat: 91`.
  - DB:
    - The first claim on a new token gives ORIGIN with no giver and passageNumber 1.
    - The second claim by another key gives GOOD_DEED with giver = the first receiver.
    - The same key as the current holder gives `currentHolder` and nothing is written.
    - A former holder claims again and gets ok (loop).
    - A future date gives `dateInFuture`; a date before the last one gives `dateBeforePrevious`; a date equal to the last one is ok.
    - **Concurrency:** `Promise.all` of two claims by two keys on a token that has one passage → 3 passages; their givers are [null, r1, r2] in order, with no duplicate giver.
    - An unknown code gives `notFound`.
    - `addGiverStory`:
      - the giver gives ok, with the story role GIVER;
      - another key gives `notGiver`;
      - a second time gives `alreadyExists`;
      - a disputed passage gives `disputed`.
- [ ] **Step 2–4:** RED, implement, GREEN.
- [ ] **Step 5: Commit** `feat: add token claim and giver story with ordered transactions`

### Task 4: Viewer-aware token page

**Files:**
- Create: `src/server/token-access.ts`, which extracts steps 1 to 4 of the current `src/app/(main)/j/[code]/page.tsx`.
- Modify: `src/app/(main)/j/[code]/page.tsx`, `src/components/token/*` (header, history, new components `claim-cta.tsx` and `turn-reminder.tsx`), and `messages/*.json`.

**Interfaces:**
- Consumes: `getBrowserKeyHash`, `getViewer` (Task 1), `getTokenView`.
- Produces:
  - `resolveTokenVisit(rawCode: string, scanned: boolean): Promise<{ kind: "notFound" } | { kind: "redirect"; to: string } | { kind: "blocked"; until: Date } | { kind: "ok"; code: string; tokenId: string }>`. It does malformed → canonical redirect → block check → existence, and records a failure when the token is unknown. It is reused by every `/j/[code]/*` page. `tokenExists` may become `findTokenId(code): Promise<string | null>` in `src/server/token-view.ts`.
  - Page states, after `ok`:
    - **Access:** `scanned || viewer.isCurrentHolder || viewer.isFormerHolder` shows the journey. Otherwise it stays the Lot 2 unscanned view.
    - **Neuf** (no passage, scanned): the title, a paragraph and the CTA « Lancer la chaîne ». The paragraph and other texts come from `Main.dc.html` state `neuf`.
    - **Scan** (scanned, not the current holder): title « Un jeton en voyage », the banner « Tu as ce jeton en main ? Réclame-le pour suivre son voyage. Sans réclamation, cette consultation est ponctuelle. », and the CTA « Je viens de recevoir ce jeton ».
    - **Actuel** (current holder, scanned or not): title « Ce jeton est entre tes mains », the « À TON TOUR » reminder block (text from `Main.dc.html`), no CTA, no « Comment ça marche ? ».
    - **Ancien** (former holder, not scanned): title « Ce jeton a continué sa route », and the holder line. On each passage whose id is in `viewer.givenPassageIds` and that has no giver story and is not disputed, a link « Ajouter ma version » to `/j/<code>/version/<passageId>`.
  - CTA: one button under the header, plus a bar fixed at the bottom while scrolling, positioned above the navigation bar so that the central Scanner button never overlaps it (spec 14.1). Both link to `/j/<code>/claim?scan=1`.
  - Story text keeps line breaks (`whitespace-pre-line`).

- [ ] **Step 1: Tests**
  - Unit test of a pure `tokenPageState({ scanned, hasPassages, viewer })` that returns `"unscanned" | "neuf" | "scan" | "actuel" | "ancien"` (`src/lib/token-page-state.ts` + test), covering every row of the state table:
    - The current holder with `scanned` gives `"actuel"`.
    - A former holder with `scanned` gives `"scan"`.
    - A former holder without `scanned` gives `"ancien"`.
    - A stranger without `scanned` gives `"unscanned"`.
    - No passages with `scanned` gives `"neuf"`.
    - No passages without `scanned` gives `"unscanned"`.
  - Existing e2e tests stay green.
- [ ] **Step 2–4:** RED, implement, GREEN (`npm run test:e2e`).
- [ ] **Step 5: Commit** `feat: show claim, holder and former-holder states on the token page`

### Task 5: Place picker

**Files:**
- Create: `src/components/place-picker/place-picker.tsx` (client), `place-picker-lazy.tsx` (`next/dynamic`, `ssr: false`), `place-search.tsx`, and `src/lib/place-picker-state.ts` (+ test).
- Modify: `messages/*.json`.

**Interfaces:**
- Produces: `<PlacePicker value={PlaceValue | null} onChange={(v: PlaceValue | null) => void} />`, with `type PlaceValue = { precision: "EXACT" | "CITY"; lat: number; lng: number; locationLabel: string }`.
- Behaviour:
  - Toggle « Point précis » (default) / « Ville seulement », as segmented buttons with `aria-pressed` (see `Recit.dc.html`).
  - On mount: `navigator.geolocation.getCurrentPosition` (timeout 10 s). On success, place a draggable Leaflet marker (an `L.marker` with an `L.divIcon`, so no image assets are needed), then call `/api/places/reverse` to get the label.
  - Dragging the marker, or tapping the map, moves the point. Reverse is called again, debounced 1 s.
  - On refusal or error, show the city search (`/api/places/search`). Picking a result sets the point and the label. The search is always reachable through a « Chercher une ville » link.
  - « Ville seulement » uses the city coordinates returned by reverse or search, with a non-draggable marker and the text « Seule la ville de {ville} sera affichée. ».
  - Exact texts: « Où ? », « Point précis », « Ville seulement », « Tu peux déplacer le point pour rester discret. » (`Recit.dc.html`).
  - If the reverse lookup fails or finds no city, the label is empty and the message is « On ne trouve pas de ville ici. Cherche-la. ». `value` is `null` until a label exists.
  - The map is 180 px high with 20 px rounded corners, shows the attribution « © OpenStreetMap » linked to the copyright page, and has an `aria-label` that describes it.
- [ ] **Step 1: Tests:** a pure reducer `placePickerReducer(state, action)` in `place-picker-state.ts`. Actions: geolocated, reverse ok/failed, moved, precision toggled, search picked. It asserts:
  - the `value` emitted for each action;
  - that CITY mode uses the city coordinates, not the marker's;
  - that the label resets on move until reverse answers.
- [ ] **Step 2–4:** RED, implement, GREEN.
- [ ] **Step 5: Commit** `feat: add place picker with geolocation, movable point and city search`

### Task 6: Claim flow, confirmation and giver version

**Files:**
- Create:
  - the layout `src/app/(flow)/layout.tsx` (no bottom nav; a back arrow is provided per page);
  - `src/app/(flow)/j/[code]/claim/page.tsx`, `claim-flow.tsx` (client, two steps) and `actions.ts`;
  - `src/app/(flow)/j/[code]/version/[passageId]/page.tsx`, `giver-form.tsx` and `actions.ts`;
  - `src/app/(main)/j/[code]/thanks/page.tsx`.
- Modify: `messages/*.json`.

**Interfaces:**
- Consumes: `resolveTokenVisit` (Task 4), `getViewer`, `issueBrowserKey`, `getBrowserKeyHash` (Task 1), `claimToken`, `addGiverStory`, `claimInputSchema`, `storyTextSchema` and `todayInParis` (Task 3), and `PlacePicker` (Task 5).
- Claim page `/j/[code]/claim?scan=1`:
  - It goes through `resolveTokenVisit`. Without `scan=1`, or when the viewer is the current holder, it redirects to `/j/<code>`.
  - Mode: `origin` when the token has no passage, otherwise `passage`.
  - **Step 1, identification** (`Identification.dc.html`):
    - Title « Tu lances la chaîne ! » or « Super, tu as reçu ce jeton ! », then « Comment veux-tu apparaître dans son histoire ? ».
    - Field « Ton pseudo », prefilled with `viewer.knownPseudonym`.
    - The note « Sans compte, tu ne pourras pas suivre le voyage du jeton plus tard. ».
    - Button « Continuer avec ce pseudo », greyed out while empty.
  - **Step 2, story** (`Recit.dc.html`):
    - Title « Lance la chaîne » or « Raconte ta bonne action », then « Tu publies en tant que {pseudo} · changer », where « changer » goes back to step 1 and keeps the inputs.
    - Question « Pourquoi lances-tu cette chaîne ? » or « Qu'est-ce qui s'est passé ? », with the matching placeholder and the `n / 1000` counter.
    - « Quand ? » is a date input: default `todayInParis()`, `max` = today, `min` = the last passage's date.
    - `PlacePicker`.
    - Consent box « J'accepte que ce récit soit publié si ce jeton devient jeton du mois. » and age box « J'ai 15 ans ou plus, ou l'accord d'un parent. ».
    - « Enregistrer », with the SubmitHint « Pour enregistrer : » followed by the missing items joined with « et » (« écris au moins 3 caractères », « choisis un lieu », « confirme ton âge »), then « . ».
  - React Hook Form + `zodResolver(claimInputSchema)`. The action calls `issueBrowserKey()` and `claimToken`.
    - On ok: `redirect("/j/<code>/thanks")`.
    - Otherwise it returns the error key. The messages are `currentHolder` « Ce jeton est déjà entre tes mains. », `dateInFuture` « La date ne peut pas être dans le futur. » and `dateBeforePrevious` « La date ne peut pas être avant le passage précédent. ».
    - The form keeps every input after an error.
- Thanks page `/j/[code]/thanks` (`Confirmation.dc.html`, with the navigation bar):
  - Only for the current holder; otherwise redirect to `/j/<code>`.
  - « Merci ! Ce jeton est à toi. »
  - « C'est le {n, selectordinal, …} passage du jeton {code}. » as an ICU selectordinal: FR `one {#er} other {#e}`, EN `one {#st} two {#nd} few {#rd} other {#th}`.
  - « Voir son voyage » links to `/j/<code>`.
  - The « À TON TOUR » block, copied word for word.
  - No account block (ruling).
- Giver version page `/j/[code]/version/[passageId]`:
  - Only when the viewer is that passage's giver and the passage has no giver story and is not disputed; otherwise redirect to `/j/<code>`.
  - Title « Ajoute ta version », then « Raconte la bonne action que tu as faite. ».
  - A text field with the same rules and counter as the story form.
  - « Enregistrer » with a SubmitHint. On ok, redirect to `/j/<code>`.
  - EN translations for all new texts.
- [ ] **Step 1: Tests:** unit tests of the missing-items hint builder `claimMissingHint(state)` (pure, in `src/lib/claim-hint.ts`) for every combination. The flows themselves are covered by Task 7's e2e.
- [ ] **Step 2–4:** RED, implement, GREEN (`npm run build` included).
- [ ] **Step 5: Commit** `feat: add claim flow, confirmation and giver version`

### Task 7: End-to-end chain, CI and progress

**Files:**
- Create: `e2e/claim-chain.spec.ts`.
- Modify: `e2e/fixtures/seed.ts` (add the new token `E2EA-CHAN-4444` with no passage; global-setup recreates it), `.github/workflows/ci.yml` (nothing new unless needed), `docs/deploiement.md` (`NOMINATIM_URL`, and why HTTPS also matters for geolocation), and `CLAUDE.md` (« 3. Réclamation : **terminé** », « 4. Comptes : **à démarrer** »).

- [ ] **Step 1: e2e** `claim-chain.spec.ts`. Each actor is a separate browser context with `geolocation: { latitude: 48.5734, longitude: 7.7521 }` and `permissions: ["geolocation"]`. `page.route("**/api/places/reverse**")` and `page.route("**/api/places/search**")` are stubbed to return Strasbourg or Colmar, so the e2e never calls Nominatim.
  1. Actor A opens `/j/E2EA-CHAN-4444?scan=1` and sees « Lancer la chaîne ». Pseudo « Alice », text, today's date, the default place, age box → « Merci ! Ce jeton est à toi. » and « 1er passage ».
  2. A opens `/j/E2EA-CHAN-4444?scan=1` again: no « Je viens de recevoir ce jeton », title « Ce jeton est entre tes mains ». A direct `/claim?scan=1` redirects to the token page.
  3. Actors B, C, D, E each claim in turn, which makes the 5th passage. Each sees « {n}e passage », and the summary shows « 4 bonnes actions ».
  4. A (former holder) opens `/j/E2EA-CHAN-4444` without `scan`: the « Ancien » state with « Ajouter ma version » on the A→B passage. A adds a version, and it appears as « Le mot de Alice, qui a donné le jeton ». The link then disappears.
  5. B scans again and claims again (loop). The history shows B twice.
  6. The submit button is disabled with the hint while the text has 2 characters; the age box works the same way.
  7. A user who refuses geolocation (a context without the permission) can search « Colmar », pick it and submit.
- [ ] **Step 2:** everything green locally: `npm run lint && npm run typecheck && npm test && npm run test:e2e && npm run build`.
- [ ] **Step 3: Commit** `test: add end-to-end chain without accounts and update progress`

**Lot done when:** a full chain works without any account, from the first holder to the fifth passage, as shown by `claim-chain.spec.ts`.
