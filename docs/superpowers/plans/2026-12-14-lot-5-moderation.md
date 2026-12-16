# Lot 5 : Modération — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Anyone who can see a story can report it from the token page, with or without an account. « Ce récit me concerne » hides the story at once, and « Contenu inapproprié » hides it after 3 different people. An admin handles each report on a computer or a phone: queue, detailed record, 6 actions, moderation log. Admins can also look up any token (hidden content included) or any account. The token page shows the special cases: hidden story, « Passage contesté », « Pseudo masqué ». People are told by email: the reporter about the decision, the author about hidden content, and the admins every morning while reports wait. This lot also closes the follow-ups left by Lots 3 and 4: claim limits, the story-edit race, the hidden-story notice and the attach filter.

**Architecture:**
- **A report always starts from a visible story.** It stores its *target* (`STORY`, `PASSAGE` or `PSEUDONYM`, see R1), which drives grouping and automatic hiding. It also stores its *context* (story, passage, author holder), so every admin action applies to every record.
- **One queue item = one target.** All open reports on the same target form one record. One admin decision resolves them all. `Report.decisionId` links each report to its decision, and decisions without a report (restore, user deletion) are logged too.
- **Masking is a flag, never a rewrite.** `Holder.pseudonymMasked` and `User.pseudonymMasked` keep the original pseudonym for admins and for restoring. The public read model turns a masked name into `{ masked: true }`, so the original never leaves the server.
- **Mails never block an action.** Domain functions return the `MailMessage[]` they want sent. Server actions hand them to `sendInBackground` (Next `after()`). The scheduler awaits its own mails.
- **In-process scheduler.** `src/instrumentation.ts` starts a `setTimeout` chain in the Node runtime. A `JobRun` row with a unique `(job, runKey)` makes every run happen once, even across restarts or two instances.

**Tech Stack:** Next.js 16 App Router (server actions, `after()`, `instrumentation.ts`), Prisma 7 + PostgreSQL 17 (`SELECT … FOR UPDATE`), next-intl 4 (`createTranslator` for emails), React Hook Form + Zod, native `<dialog>`, Vitest + Testing Library, Playwright.

**Spec:** `docs/conception.md`, sections 3, 6.1, 6.5, 6.7, 8 (Admin), 9, 12, 14.1 (« Cas particuliers à afficher »), 14.8, 14.11 and 15 (Lot 5). Mockups: `docs/maquettes/Signaler.dc.html`, `Admin.dc.html`, `AdminMobile.dc.html` (views `liste` and `fiche`; `AdminMobileFiche.dc.html` only imports the `fiche` view), and `Main.dc.html` (« Signaler » buttons, masked story card).

## Global Constraints

- All Lot 1 to Lot 4 constraints still hold:
  - Code and commits in English. UI in French (tutoiement) and English. No hard-coded UI text, and the parity test `src/i18n/messages.test.ts` passes.
  - Mobile first at 390 px, with the palette and shapes of `src/app/globals.css`. No versioned secrets. npm only, **no new dependency** in this lot.
  - Every submit button stays greyed out while its form is incomplete, with a `SubmitHint` below that names what is missing. The items are joined with `Intl.ListFormat`, as in `claim-flow.tsx`.
  - Server functions take the user id from `getCurrentUser()` and the browser key from the cookie, never from client input. Mutations only happen in server actions.
- Texts are copied **word for word** from the mockups (`Signaler`, `Admin`, `AdminMobile`, `Main`) and from spec 14.1 / 14.8. This plan gives the copy that neither has. Every new text also gets an English translation.
- Explanation length: **10 to 1000 characters after trim**. **5 reports per person per rolling 24 h.** « Contenu inapproprié » hides the story at **3 different people**.
- Admin guard: every admin page calls `requireAdminPage(<its path>)` and exports `dynamic = "force-dynamic"`. Every admin server action starts with `isAdminUser(await getCurrentUser())` and refuses with `{ error: "forbidden" }` before reading any input. Hidden text, original pseudonyms and reporter emails are only loaded by `src/server/moderation-queue.ts` and `src/server/admin-views.ts`, and only admin pages import them.
- Emails: plain text plus simple HTML, every value HTML-escaped, links built from `getAppUrl()`. They go out in the recipient's `User.locale`; for a reporter without an account, in `Report.locale`.
- DB tests live in `src/server/**/*.test.ts` inside `describe.skipIf(!process.env.DATABASE_URL)`. They use a random salt for emails, codes and hashes, and delete what they created in `afterAll`. Other test files share the database, so tests never assert a **global** count (queue size, admin list): they filter by their own keys and codes.
- Each schema change is its own migration: `npx prisma migrate dev --name <name>` against the dev database (`DATABASE_URL` in `.env`, localhost:5434). Never start, stop or modify Docker containers.
- Not in this lot:
  - Lot 6: in-app notifications (`Notification` rows of type `STORY_HIDDEN` / `REPORT_RESOLVED`), push.
  - Lot 7: the « Jeton du mois » job (it plugs into the Task 9 job registry), and the 72 h target in the legal notice.
  - V2: photos (`PHOTO` target), « J'apparais sur cette photo », authors contesting a masking.

## Rulings (made before execution)

Decisions given by the controller:

- **C1. Scheduler.**
  - In-process, started from `register()` in `src/instrumentation.ts`, Node runtime only. No new dependency: the next run is computed in Europe/Paris and fed to a `setTimeout` chain.
  - The daily admin recap runs at **08:00 Europe/Paris**.
  - Idempotence comes from the `JobRun` table, unique on `(job, runKey)`, where `runKey` is the Paris date of the slot.
  - `SCHEDULER_DISABLED=1` turns it off (set in e2e and CI).
  - The job registry is ready for Lot 7's monthly job (`dayOfMonth` slot).
  - Cost if wrong: one module, no data change.
- **C2. A person.** A logged-in reporter is `u:<userId>`; otherwise `e:<normalized email>`. The device id is stored too. Limit: 5 per person per **rolling 24 h** (R3). Cost: constants.
- **C3. V1 targets.** `STORY` and `PASSAGE`; `PSEUDONYM` maps as in R1. `PHOTO` is unused.
- **C4. Reporter relation.** Computed server-side from the viewer identity (R4), never read from input.
- **C5. Emails.** They reuse `sendMail` and `renderEmail`, go out in the background, and use FR/EN by account locale or by the locale stored at report time (`Report.locale`).
- **C6. « Supprimer le compte ».** For an account, it runs the `erase` deletion of Lot 4. For a pseudonym-only author, see R8.
- **C7. « Remplacer le pseudo ».** It shows « Pseudo masqué » on every passage of that holder, or of all the account's holders, plus `User.pseudonym`. The account owner is invited to choose a new one (R7).
- **C8. Moderation log.** One `ModerationDecision` row per decision: admin, action, date, reports, optional comment. Restoring is an action too: enum value `RESTORE`.
- **C9. Admin layout.** Tabs « Signalements (n) » / « Jetons » / « Utilisateurs » / « Journal ».
  - Desktop: side menu, queue on the left, record on the right, the 6 actions under the record.
  - Mobile: horizontal tabs, card queue, full-screen record with « 1 sur 5 », and Rejeter / Masquer fixed at the bottom.
- **C10. Guard.** The guard reads the role from the database on every admin page, route and action. Admin pages are never cached for anyone else.

Rulings made in this plan (spec silent or in conflict):

- **R1. Target mapping.** Every report is filed from a visible story `S` (passage `P`, author holder `H`):

  | Reason | Target |
  | --- | --- |
  | `CONCERNS_ME`, `INAPPROPRIATE`, `OTHER` | `STORY`, `S.id` |
  | `PSEUDONYM_INAPPROPRIATE` | `PSEUDONYM`, `H.id` |
  | `ABUSIVE_CLAIM` | `PASSAGE`, `P.id`; only from a `RECEIVER` or `ORIGIN` story, because a giver did not claim anything |

  - The report also keeps `storyId` (nullable, `SetNull`), `passageId` and `subjectHolderId` as its context.
  - Why: one data path for every reason, and every action has a subject.
  - Cost if wrong: mapping function plus queries.
- **R2. Where « Signaler » appears.**
  - One button at the bottom right of each passage card, for its receiver or origin story (`Main.dc.html` position).
  - One more inside the giver box when a giver story is visible. The spec says « sur chaque récit »; the mockup only shows cards without a giver story.
  - No button on a hidden story or a disputed passage. The server refuses such reports with `notFound`.
  - The sheet hides « Réclamation abusive » for a giver story.
  - An author may report their own story.
- **R3. Limits and identity.**
  - Rolling 24 h windows, counted from the `reports` table (no new table):
    - 5 reports per person (`reporterKey`);
    - 10 per device (`deviceId`). A request without a device cookie counts as device `"anonymous"`, so cookie-less scripts share one quota.
  - A second **open** report by the same person on the same target is refused (`already`).
  - The 3-people rule counts distinct `reporterKey` among **open** `INAPPROPRIATE` reports on the story.
  - The story row is locked during filing, so concurrent reports serialise.
  - Cost: constants.
- **R4. Reporter relation**, by precedence:
  1. `INVOLVED`: the reporter (browser key or account, through `isHolderOf`) is the giver or the receiver of the reported passage;
  2. `CURRENT_HOLDER`;
  3. `FORMER_HOLDER`;
  4. `SCAN`.
- **R5. Grouping and log.**
  - Queue item key: `<targetType>.<targetId>`. The tab count is the number of items. Order: currently hidden content first, then by oldest open report.
  - Schema changes:
    - `ModerationDecision.reportId` is dropped. Reports point to their decision through `Report.decisionId`.
    - A decision keeps snapshots `targetType`, `targetId`, `tokenCode` and `subjectName` (the holder's pseudonym at decision time), so the log survives deletions.
    - `Report.authorId` (data-model draft: the reporter as `Detenteur`) and `browserFingerprint` are replaced by `reporterUserId`, `reporterKey`, `deviceId` and `subjectHolderId`. The `reports` table is empty today.
  - Cost: one migration.
- **R6. What each action does** (context story `S`, passage `P`, author holder `H`):

  | Action | Effect | Reports become | Enabled when |
  | --- | --- | --- | --- |
  | Rejeter | `S.hidden = false` for a `STORY` target only | `REJECTED` | always |
  | Masquer | `S.hidden = true`; on an already hidden story it confirms the hiding | `ACCEPTED` | `S` exists |
  | Supprimer | deletes `S` and its versions | `ACCEPTED` | `S` exists |
  | Marquer contesté | `P.disputed = true` | `ACCEPTED` | `P` not disputed |
  | Remplacer le pseudo | masks `H` (scope in R7); on a masked pseudonym it confirms the masking | `ACCEPTED` | `H.pseudonym` not null |
  | Supprimer le compte | R8; on an author already erased it confirms the erasure | `ACCEPTED` | `H` not an admin account |

  - The 6 buttons are always rendered; the unavailable ones are `disabled`.
  - A story deleted by its author shows « Ce récit n'existe plus. ».
  - Cost: rules in one function.
- **R7. Masked pseudonyms.**
  - Scope:
    - account holder: `User.pseudonymMasked` plus every holder of the account;
    - pseudonym-only holder: that holder, plus the holders with the same `browserToken`, `userId` null and the same pseudonym.
  - While the account is masked, a new claim creates its holder masked too, and the claim screen shows « Pseudo masqué ».
  - Mon compte shows the banner « Ton pseudo a été masqué par la modération. Choisis-en un nouveau. » with an empty pseudonym field. Saving a pseudonym clears every mask of the account.
  - `knownPseudonym` never offers a masked pseudonym.
  - « Rétablir » removes the mask on the same scope.
  - Cost: none.
- **R8. « Supprimer le compte » without an account.**
  - It deletes the stories of the holder and of the same browser's unattached holders, then anonymises those holders (`pseudonym`, `browserToken` null).
  - For an account, it is `deleteAccount(userId, "erase")` inside the decision's transaction.
  - No email goes to the deleted person (the spec is silent, and the account is gone).
- **R9. Which mail for which event.**
  - Reporter: every resolved report gets « Ton signalement a été traité » (accepted) or « Ton signalement a été examiné » (rejected). The mail has **no link**: a token link would show the claim button (with `?scan=1`) or nothing.
  - Author with an account:
    - « Ton récit a été masqué » only when the story goes from visible to hidden (automatic hiding or Masquer);
    - « Ton récit a été supprimé » on Supprimer;
    - « Ton passage a été marqué comme contesté » to the **receiver** of `P` on Marquer contesté;
    - « Choisis un nouveau pseudo » on Remplacer le pseudo.
  - Rejeter and Supprimer le compte send nothing to the author.
- **R10. Admin note.** No comment field on the record (the mockup has none). The two destructive actions (Supprimer, Supprimer le compte) ask for confirmation, with an optional « Note pour le journal (facultatif) » (max 500), saved as `comment`.
- **R11. Disputed passage card.** The pill « Passage contesté » next to the name, a single line « Ce récit a été masqué par la modération. », no giver box and no « Signaler ».
- **R12. Claim limits** (Lot 3 follow-up), checked under the token lock and counted from `passages`, so no new table:
  - per token: 10 claims per hour and 30 per 24 h;
  - per browser key or account: 5 claims per 24 h.
  - Reason `tooMany`, with the message « Trop d'enregistrements pour le moment. Réessaie plus tard. ».
  - Cookie-less scripts mint a key per request, so the per-token limit is the one that holds; the IP limit stays at the reverse proxy (docs).
  - The e2e chain makes 6 claims on one token in a minute, which stays under the limit.
  - Cost: constants.
- **R13. One page for the queue and the record.**
  - `/admin/reports?item=<key>`. On desktop, the list and the record sit side by side, and without `item` the first item is shown. On mobile, `item` switches to the full-screen record.
  - After a decision, the page goes to the next item, or to the list when none is left.
  - « Masquer » and « Rétablir » also exist on the admin token page, without a report, and are logged.
- **R14. Author history** is computed for every author:
  - an account covers all its holders; a pseudonym-only author covers that holder;
  - the mockup's « Historique indisponible sans compte » is replaced by real data.
  - Labels are neutral (« Ancien détenteur du jeton »), not the mockup's gendered examples.
- **R15. « Réclamation abusive (jeton enregistré sans l'avoir reçu) »** (spec 14.8), not the mockup's short « Réclamation abusive »: the meaning is not guessable. After sending, « Ce contenu est masqué en attendant notre vérification. » shows whenever the report hid the story (spec: for « J'apparais », a V2 reason).
- **R16. Scheduler details.**
  - At start, each job also runs for its most recent past slot (catch-up). The `JobRun` row makes that a no-op when the slot already ran.
  - A run that throws deletes its row, so the next start retries it.
  - Timers are chunked to at most 6 h and `unref()`'d.
  - `register()` does nothing when `NEXT_RUNTIME !== "nodejs"`, when `SCHEDULER_DISABLED === "1"`, or during `NEXT_PHASE === "phase-production-build"`. A `globalThis` flag prevents double starts.
- **R17. Report sheet = native `<dialog>`** opened with `showModal()`: built-in focus trap and Escape, no new dependency.
- **R18. Story edit race** (Lot 4 follow-up): `editStory` locks the story row (`SELECT … FOR UPDATE`) before reading the text. The edit page of a hidden story says « Ce récit est masqué par la modération. Il le restera après tes modifications. ».
- **R19. Retention.** Reports keep the reporter's email after the reporter deletes their account (`reporterUserId` is set to null): it is moderation evidence. The retention period is in « Décisions en attente ».

## Review Focus

1. **Simultaneous reports on one story:**
   - the 3rd « Contenu inapproprié » arrives from two browsers at once;
   - the same person double-taps « Envoyer ».
   - Expected: the story is hidden exactly once, the author gets one email, and there is never a second open report from the same person.
   - → Task 3 (`Promise.all` tests).
2. **Two admins, or a double tap on the mobile bar, deciding the same item:** one decision row, one mail per reporter; the other click gets « Ce signalement a déjà été traité. ». → Task 6 (`Promise.all` test), Task 7 (action maps `alreadyHandled`).
3. **A masked pseudonym or hidden text reaching a non-admin.** The original pseudonym must not appear in:
   - the token view data (summary, history, giver note);
   - the claim prefill (`knownPseudonym`);
   - a new claim made by the masked account.
   - → Task 1.
4. **The reported content changes before the admin acts:**
   - The author edits it: the report stays, and the record shows the new text plus the previous version.
   - The author deletes it, or deletes their account: the record shows « Ce récit n'existe plus. », only the possible actions are enabled, and deciding does not crash.
   - → Task 5, Task 6.
5. **Scheduler across DST and restarts:**
   - 08:00 Paris is right on 2026-03-29 and 2026-10-25;
   - a start at 09:00 sends today's recap once, and a second start the same day sends nothing;
   - a failed run is retried at the next start.
   - → Task 9.

---

### Task 1: Moderation schema, masked pseudonyms and special cases on the token page

**Files:**
- Create: `src/lib/display-name.ts` (+ test), `src/components/token/history.test.tsx`.
- Modify:
  - `prisma/schema.prisma` → migration `moderation`:
    - enum `ModerationAction`: add `RESTORE`.
    - `Holder`: `pseudonymMasked Boolean @default(false) @map("pseudonym_masked")`. The relation `reports` is renamed `reportsAbout Report[] @relation("ReportSubject")`.
    - `User`: `pseudonymMasked Boolean @default(false) @map("pseudonym_masked")`, `reportsFiled Report[]`.
    - `Report`:
      - remove `authorId` and `browserFingerprint`;
      - add `storyId String? @map("story_id")` (Story, `onDelete: SetNull`), `passageId String @map("passage_id")` (Passage, `onDelete: Cascade`) and `subjectHolderId String @map("subject_holder_id")` (Holder `"ReportSubject"`, `onDelete: Restrict`);
      - add `reporterUserId String? @map("reporter_user_id")` (User, `onDelete: SetNull`), `reporterKey String @map("reporter_key")`, `deviceId String @map("device_id")` and `locale Locale`;
      - add `decisionId String? @map("decision_id")` (ModerationDecision, `onDelete: SetNull`) and `resolvedAt DateTime? @map("resolved_at")`;
      - indexes `[reporterKey, createdAt]`, `[deviceId, createdAt]` and `[subjectHolderId]` (existing ones kept).
    - `ModerationDecision`:
      - remove `reportId` and its relation;
      - add `targetType ReportTargetType? @map("target_type")`, `targetId String? @map("target_id")`, `tokenCode String? @map("token_code")`, `subjectName String? @map("subject_name")` and `reports Report[]`;
      - `admin` relation `onDelete: Restrict`; `@@index([createdAt])`.
    - `Story` and `Passage`: back-relations `reports Report[]`.
  - `src/lib/token-view-types.ts`: `receiverName`, `giverName` and `TokenSummary.holderName` become `DisplayName`.
  - `src/server/token-view.ts` (+ test), `src/lib/token-summary.ts` (+ test).
  - `src/server/viewer.ts` (+ test), `src/server/claim.ts` (+ test).
  - `src/server/sessions.ts` (`SessionUser.pseudonymMasked`), `src/server/profile.ts` (+ test).
  - `src/components/token/history.tsx`, `token-summary.tsx`.
  - The claim page: `accountPseudonym` is « Pseudo masqué » when the account is masked.
  - `src/app/(main)/account/profile-section.tsx` and the account page.
  - `messages/*.json`.

**Interfaces:**
- Produces:
  - `type DisplayName = string | null | { masked: true }`. `null` is an anonymous holder (Lot 4); `{ masked: true }` is a pseudonym hidden by moderation.
  - `displayNameOf(h: { pseudonym: string | null; pseudonymMasked: boolean }): DisplayName`: masked wins over null.
  - `nameKind(n: DisplayName): "named" | "anonymous" | "masked"`.
  - `getTokenView` selects `pseudonymMasked` and never puts the original pseudonym of a masked holder in its result.
  - `Viewer.knownPseudonym` ignores holders with `pseudonymMasked: true`.
  - `claimToken` with a `userId` creates the holder with `pseudonymMasked: user.pseudonymMasked`.
  - `SessionUser.pseudonymMasked: boolean`.
  - `updatePseudonym(userId, pseudonym)` also sets `pseudonymMasked: false` on the user and all their holders.
  - `History` renders by `nameKind`:
    - masked: « Pseudo masqué »;
    - the giver note: `giverNote` with `name` = « Pseudo masqué »;
    - the add-version hint: `hint` with « Pseudo masqué ».
    - A disputed passage follows R11.
  - `TokenSummary`: a masked holder gets « Détenu par <strong>Pseudo masqué</strong> » and no avatar initial.
- Copy (FR):
  - `token.masked` « Pseudo masqué »;
  - `token.history.disputed` « Passage contesté »;
  - `account.pseudonymMasked` « Ton pseudo a été masqué par la modération. Choisis-en un nouveau. »
  - The banner is a soft box at the top of Profil, and the pseudonym field starts empty when the account is masked.

- [ ] **Step 1: Tests**
  - `display-name.test.ts`:
    - `{ pseudonym: "Max", pseudonymMasked: true }` → `{ masked: true }`;
    - `{ pseudonym: null, pseudonymMasked: false }` → `null`;
    - `{ pseudonym: "Max", pseudonymMasked: false }` → `"Max"`;
    - `nameKind` gives the 3 kinds.
  - `token-view.test.ts` (extended):
    - With holder « LeRoiDesArnaques » masked as the receiver of passage 2 and the giver of passage 3: passage 2 `receiverName` and passage 3 `giverName` equal `{ masked: true }`.
    - When it is the current holder, `summary.holderName` equals `{ masked: true }`.
    - `JSON.stringify(view)` does not contain `"LeRoiDesArnaques"`.
  - `viewer.test.ts` (extended): a browser whose only holder is masked gets `knownPseudonym: null`.
  - `claim.test.ts` (extended): user U with `pseudonymMasked: true` claims → the new holder has `pseudonymMasked: true` and `getTokenView` shows `{ masked: true }`.
  - `profile.test.ts` (extended): with U and both U's holders masked, `updatePseudonym(U, "Nouveau")` → U and the holders have `pseudonymMasked: false` and `pseudonym: "Nouveau"`.
  - `history.test.tsx` (Testing Library + `NextIntlClientProvider` with `fr.json`), on one non-origin passage:
    - `receiverName: { masked: true }` shows « Pseudo masqué »;
    - with `giverName: { masked: true }` and a visible giver story, it shows « Le mot de Pseudo masqué, qui a donné le jeton »;
    - `disputed: true` with hidden stories shows « Passage contesté » and « Ce récit a été masqué par la modération. » once, and no giver box text;
    - `receiverName: null` still shows « Un détenteur anonyme ».
- [ ] **Step 2:** RED (`npx vitest run src/lib/display-name.test.ts src/server/token-view.test.ts src/server/viewer.test.ts src/server/claim.test.ts src/server/profile.test.ts src/components/token/history.test.tsx`).
- [ ] **Step 3:** `npx prisma migrate dev --name moderation`, then implement. `npm run typecheck` lists every name display site.
- [ ] **Step 4:** GREEN, plus `npm run typecheck`.
- [ ] **Step 5: Commit** `feat: add the moderation schema and show masked pseudonyms and disputed passages`

### Task 2: Lot 3 and Lot 4 follow-ups — claim limits, edit lock, hidden notice, attach filter

**Files:**
- Modify:
  - `src/server/claim.ts` (+ test), and `src/app/(flow)/j/[code]/claim/actions.ts` (+ test) and its error mapping in `claim-flow.tsx`.
  - `src/server/stories.ts` (+ test), `src/app/(flow)/account/stories/[id]/page.tsx`.
  - `src/server/accounts.ts` (+ test).
  - `messages/*.json`.

**Interfaces:**
- Produces:
  - `CLAIM_TOKEN_HOUR_LIMIT = 10`, `CLAIM_TOKEN_DAY_LIMIT = 30`, `CLAIM_IDENTITY_DAY_LIMIT = 5`.
  - `ClaimResult` failure reasons gain `"tooMany"`. Inside the transaction, after the token lock and the `currentHolder` check, and before any write:
    - the token's passages with `createdAt > now - 1 h` must number fewer than 10;
    - those with `createdAt > now - 24 h` must number fewer than 30;
    - the passages whose receiver has `browserToken = keyHash` (or `userId = userId` when logged in), with `createdAt > now - 24 h`, must number fewer than 5.
  - `ClaimActionError` gains `"tooMany"`, with the message « Trop d'enregistrements pour le moment. Réessaie plus tard. ».
  - `editStory`: the first statement of its transaction is ``tx.$queryRaw`SELECT id FROM stories WHERE id = ${storyId} FOR UPDATE` ``; the rest is unchanged.
  - `getEditableStory(...)` also returns `hidden: boolean`. When it is true, the edit page shows the soft note « Ce récit est masqué par la modération. Il le restera après tes modifications. » above the textarea.
  - `attachBrowserHolders(userId, keyHash)`: its `where` adds `pseudonym: { not: null }` and `receivedPassages: { some: {} }`, the same set as `listAttachableHolders`.

- [ ] **Step 1: Tests**
  - `claim.test.ts`:
    - A token with 10 passages created in the last 59 min → a claim with a fresh key gives `tooMany`, and the passage count is unchanged.
    - With those 10 created 61 min ago → ok.
    - Key K received 5 passages on 5 other tokens in the last 23 h → its claim on a 6th token gives `tooMany`. The same claim by another key is ok.
    - Logged in, user U received 5 passages through holders with other browser keys → `tooMany`.
  - `claim/actions.test.ts`: `claimToken` resolving `{ ok: false, reason: "tooMany" }` → `{ error: "tooMany" }`.
  - `stories.test.ts`:
    - `Promise.all([editStory(s, U, "Texte A"), editStory(s, U, "Texte B")])` → exactly 2 versions.
    - Their texts are the original and the text saved first.
    - The current text is the other one: the set {versions, current} equals {original, "Texte A", "Texte B"}.
    - `getEditableStory` returns `hidden: true` for a hidden story.
  - `accounts.test.ts`: a holder with hash X, no user and **no received passage** stays unattached after `attachBrowserHolders(u, X)`. The count returned equals `listAttachableHolders(X).length` taken just before.
- [ ] **Step 2–4:** RED, implement, GREEN.
- [ ] **Step 5: Commit** `fix: limit claims per token and device, serialize story edits, align attach filter`

### Task 3: Reporting domain and moderation emails

**Files:**
- Create:
  - `src/lib/report-input.ts` (+ test).
  - `src/server/reports.ts` (+ db test).
  - `src/server/moderation-mail.ts` (+ test).
  - `src/server/mail-queue.ts` (+ test).
- Modify: `src/server/email-templates.ts` (+ test), `messages/*.json` (namespace `emails`).

**Interfaces:**
- Consumes: `normalizeEmail`, `emailSchema` (Lot 4), `getViewer`, `ViewerIdentity`, `isHolderOf`, `sendMail`, `MailMessage`.
- Produces:
  - `src/lib/report-input.ts` (client-safe):
    - `REPORT_REASONS = ["CONCERNS_ME", "INAPPROPRIATE", "PSEUDONYM_INAPPROPRIATE", "ABUSIVE_CLAIM", "OTHER"] as const` (sheet order), and `type ReportReasonKey`.
    - `EXPLANATION_MIN = 10`, `EXPLANATION_MAX = 1000`.
    - `reportInputSchema = z.object({ storyId: z.string().min(1).max(64), reason: z.enum(REPORT_REASONS), explanation: z.string().trim().min(10).max(1000), email: z.union([z.literal(""), emailSchema]).optional() })`, with types `ReportInput` / `ReportData`.
    - `reportMissing({ reasonOk, explanationOk, emailOk, needsEmail }: Record<string, boolean>): ("reason" | "explanation" | "email")[]`, in that order; `"email"` only when `needsEmail`.
  - `src/server/reports.ts`:
    - `REPORT_PERSON_DAILY_LIMIT = 5`, `REPORT_DEVICE_DAILY_LIMIT = 10`, `REPORT_WINDOW_MS = 86_400_000`, `AUTO_HIDE_DISTINCT_PEOPLE = 3`.
    - `reportTargetFor(reason: ReportReasonKey, story: { id: string; passageId: string; authorId: string; authorRole: StoryRole }): { targetType: "STORY" | "PASSAGE" | "PSEUDONYM"; targetId: string } | null`: R1. It returns `null` for `ABUSIVE_CLAIM` on a `GIVER` story.
    - `reporterRelation(passage: { giver: { browserToken: string | null; userId: string | null } | null; receiver: { browserToken: string | null; userId: string | null } }, viewer: Viewer, identity: ViewerIdentity): ReporterRelation`: R4, using `isHolderOf` for `INVOLVED`.
    - `type FileReportResult = { ok: true; hidden: boolean; mails: MailMessage[] } | { ok: false; reason: "notFound" | "emailRequired" | "notAllowed" | "limit" | "already" }`.
    - `fileReport(data: ReportData, ctx: { identity: ViewerIdentity; userEmail: string | null; deviceId: string | null; locale: "fr" | "en" }, now?: Date): Promise<FileReportResult>`. It runs in one transaction:
      1. `SELECT id FROM stories WHERE id = $1 FOR UPDATE`. A missing story, `hidden`, or `passage.disputed` → `notFound`.
      2. `reportTargetFor` null → `notAllowed`.
      3. Reporter: logged in → `u:<id>` with the account's email. Otherwise `email` (already normalized by the schema), and when it is missing or empty → `emailRequired`.
      4. Limits (R3): `limit` when ≥ 5 reports by `reporterKey`, or ≥ 10 by `deviceId ?? "anonymous"`, with `createdAt > now - 24 h`. An open report with the same `reporterKey` and target → `already`.
      5. Create the report (`relation` from `reporterRelation`, `locale` = `ctx.locale`, `status: OPEN`).
      6. Auto-hide (`STORY` targets only): `CONCERNS_ME`, or ≥ 3 distinct `reporterKey` among open `INAPPROPRIATE` reports on the story → `story.hidden = true`. `hidden` in the result is true only when this report made the story go from visible to hidden.
      7. When it did, and `subjectHolder.userId` is set: `mails = [storyHidden mail to that user]`.
  - `src/server/moderation-mail.ts`:
    - `type Recipient = { email: string; locale: "fr" | "en"; pseudonym: string | null }`.
    - `moderationMail(kind: ModerationEmailKind, to: Recipient, values: Record<string, string | number>, linkPath?: string): Promise<MailMessage>`: it calls `renderEmail` with `link = getAppUrl() + linkPath` when given.
  - `email-templates.ts`:
    - `EmailKind` adds `"reportAccepted" | "reportRejected" | "storyHidden" | "storyDeleted" | "passageDisputed" | "pseudonymReplaced" | "adminRecap"`.
    - `type ModerationEmailKind` is the union of those 7.
    - New signature: `renderEmail(kind, locale, vars: { pseudonym?: string | null; link?: string; values?: Record<string, string | number> })`. Existing callers are unchanged.
    - The greeting is `hello` with a pseudonym and `helloNoName` « Bonjour, » without one.
    - The button and link block are rendered only when `link` is set; `outro` only when `t.has(`${kind}.outro`)`.
  - Exact FR copy (EN in `en.json`; EN subjects: « Your report has been handled », « Your report has been reviewed », « Your story has been hidden », « Your story has been deleted », « Your passage has been marked as disputed », « Choose a new pseudonym », `{count, plural, one {Ricochet: # report pending} other {Ricochet: # reports pending}}`):
    - reportAccepted:
      - subject « Ton signalement a été traité »;
      - intro « Merci d'avoir signalé un contenu sur le jeton {code}. Nous l'avons examiné et nous avons agi : {decision, select, HIDE {le contenu est masqué} DELETE {le contenu est supprimé} MARK_DISPUTED {le passage est marqué comme contesté} REPLACE_PSEUDONYM {le pseudo est remplacé} DELETE_ACCOUNT {le compte de son auteur est supprimé} other {le contenu est masqué}}. »;
      - no link.
    - reportRejected:
      - subject « Ton signalement a été examiné »;
      - intro « Merci d'avoir signalé un contenu sur le jeton {code}. Nous l'avons examiné et il reste visible : il ne nous semble pas contraire aux règles de Ricochet. »;
      - no link.
    - storyHidden:
      - subject « Ton récit a été masqué »;
      - intro « Ton récit sur le jeton {code} a été masqué après un signalement. Ton passage reste dans la chaîne. »;
      - link `/account`, outro « Tu le retrouves dans Mon compte. ».
    - storyDeleted:
      - subject « Ton récit a été supprimé »;
      - intro « Ton récit sur le jeton {code} a été supprimé par la modération. Ton passage reste dans la chaîne. »;
      - no link.
    - passageDisputed:
      - subject « Ton passage a été marqué comme contesté »;
      - intro « Ton passage sur le jeton {code} a été marqué comme contesté par la modération : son contenu est masqué. »;
      - no link.
    - pseudonymReplaced:
      - subject « Choisis un nouveau pseudo »;
      - intro « Après un signalement, ton pseudo a été remplacé par « Pseudo masqué » sur tes passages. Choisis-en un nouveau dans Mon compte. »;
      - link `/account`.
    - adminRecap:
      - subject `{count, plural, one {Ricochet : # signalement en attente} other {Ricochet : # signalements en attente}}`;
      - intro `{count, plural, one {# contenu signalé attend ta décision. Le plus ancien date du {date}.} other {# contenus signalés attendent ta décision. Le plus ancien date du {date}.}}`;
      - link `/admin/reports`.
  - `src/server/mail-queue.ts`: `sendInBackground(mails: MailMessage[]): void`. It does nothing for `[]`. Otherwise it calls `after(async () => …)` from `next/server` and sends the mails one by one; each failure is caught and logged with `describeMailError`, and the next mail still goes.

- [ ] **Step 1: Tests**
  - `report-input.test.ts`:
    - An explanation of `"   court    "` is refused; `"Dix carac."` (10 characters) passes; 1001 characters are refused.
    - `email: " Bob@Mail.FR "` gives `"bob@mail.fr"`; `email: "nope"` is refused; `email: ""` passes.
    - `reportMissing({ reasonOk: false, explanationOk: false, emailOk: false, needsEmail: true })` gives `["reason", "explanation", "email"]`. With `needsEmail: false`, there is no `"email"`.
  - `email-templates.test.ts` (extended):
    - FR `reportAccepted` with `{ code: "4F7K-2QXM-H8TB", decision: "MARK_DISPUTED" }`: subject « Ton signalement a été traité »; the text starts with « Bonjour, » and contains « le passage est marqué comme contesté »; the html has no `<a `.
    - FR `adminRecap` with `count: 2`: subject « Ricochet : 2 signalements en attente »; with `count: 1`, « Ricochet : 1 signalement en attente ».
    - EN `reportRejected`: subject « Your report has been reviewed ».
    - The existing `verifyEmail` output is unchanged.
  - `mail-queue.test.ts` (mock `next/server` so that `after` runs its callback at once, and mock `./mailer`): with 2 mails where the first rejects, `sendMail` is called twice and `console.error` once; `[]` does not call `after`.
  - `reports.test.ts` (db; `getAppUrl` falls back to `http://localhost:3000` outside production). Fixture: token T, origin by Julien (pseudonym only), then Léo (account LU, locale fr), then Nina (pseudonym only, current holder), each with a story; Léo's passage also has a GIVER story by Julien. Logged-out context `{ identity: { keyHash: <fresh>, user: null }, userEmail: null, deviceId: "dev-<salt>", locale: "en" }`.
    - **Concerns me:** `CONCERNS_ME` on Léo's story with email `" Bob@Mail.FR "` gives `{ ok: true, hidden: true }`. The row has `email "bob@mail.fr"`, `reporterKey "e:bob@mail.fr"`, relation `SCAN`, locale `en`, targetType `STORY`, `passageId`/`subjectHolderId` set. The story is hidden. `mails` has length 1, `to` = LU's email, subject « Ton récit a été masqué ».
    - **No account:** `CONCERNS_ME` on Nina's story → `hidden: true`, `mails: []`.
    - **Three people:** `INAPPROPRIATE` on Julien's origin story by a@, b@ → `hidden: false`. A second one from a@ → `already`. A third person c@ → `hidden: true`.
    - **Same email, other spelling:** `"A@x.fr"` after `"a@x.fr"` → `already`.
    - **Rejected reports do not count:** 2 `REJECTED` INAPPROPRIATE rows plus 1 new one → `hidden: false`.
    - **Concurrency:** `Promise.all` of 3 INAPPROPRIATE reports by 3 new people on a fresh story with an account author → exactly one result with `hidden: true`, and the total of `mails` across the results is 1.
    - **Same person twice at once:** `Promise.all` of 2 identical reports → one ok, one `already`.
    - **Missing email:** logged out without email → `emailRequired`.
    - **Logged in:** the row has `email` = the account's email and `reporterKey "u:<id>"`; `reporterUserId` is set.
    - **Relations:** Julien's browser key reporting Léo's story (Julien gave it) → `INVOLVED`. Nina's key on Julien's origin story → `CURRENT_HOLDER`. Léo's account on the origin story → `FORMER_HOLDER`.
    - **Targets:** `ABUSIVE_CLAIM` on Nina's story → `PASSAGE` with targetId = Nina's passage id. On Julien's GIVER story → `notAllowed`. `PSEUDONYM_INAPPROPRIATE` → `PSEUDONYM` with targetId = Nina's holder id.
    - **Not visible:** a hidden story → `notFound`; a story on a disputed passage → `notFound`; an unknown id → `notFound`.
    - **Person limit:** 5 rows with key `e:lim@x.fr` at `now - 1 h` → `limit`. When the oldest is at `now - 24 h - 1 ms`, ok.
    - **Device limit:** 10 rows with `deviceId D` and 10 different emails → an 11th email from D gives `limit`. `deviceId: null` counts as `"anonymous"`.
- [ ] **Step 2–4:** RED, implement, GREEN.
- [ ] **Step 5: Commit** `feat: file reports with limits, automatic hiding and moderation emails`

### Task 4: « Signaler » sheet on the token page

**Files:**
- Create:
  - `src/components/token/report-sheet.tsx` (client, + `report-sheet.test.tsx`).
  - `src/app/(main)/j/[code]/report-actions.ts` (+ `report-actions.test.ts`).
- Modify: `src/components/token/history.tsx`, `src/app/(main)/j/[code]/page.tsx`, `messages/*.json` (namespace `report`).

**Interfaces:**
- Consumes: `reportInputSchema`, `reportMissing`, `REPORT_REASONS` (Task 3), `fileReport`, `sendInBackground` (Task 3), `getViewerIdentity`, `getCurrentUser`, `getDeviceId`.
- Produces:
  - `reportAction(input: ReportInput): Promise<{ ok: true; hidden: boolean } | { error: "invalid" | "notFound" | "emailRequired" | "notAllowed" | "limit" | "already" }>`.
    - A non-object or failed parse gives `invalid`.
    - The locale comes from `getLocale()`.
    - It calls `fileReport`, then `sendInBackground(result.mails)` on success.
  - `<ReportButton storyId: string; authorRole: "ORIGIN" | "RECEIVER" | "GIVER"; loggedIn: boolean; tone?: "default" | "origin" />`:
    - a 44 px text button with the flag icon of `Main.dc.html`, labelled « Signaler » (`#204F3A` on origin cards);
    - it opens the sheet in a native `<dialog>` (R17);
    - after a success, closing the dialog calls `router.refresh()`.
  - `History` gains `report?: { loggedIn: boolean }`. When it is set, R2 placement applies: the card's own story at the bottom right (in the same row as « Modifier mon récit »), and the giver story inside the giver box. Nothing for hidden stories or disputed passages.
  - The token page passes `report={{ loggedIn }}` in the `scan`, `actuel` and `ancien` states.
- Copy and UI (`Signaler.dc.html`; bottom sheet `rounded-t-[32px]`, grab handle, close button `aria-label` « Fermer »):
  - h1 « Signaler ce contenu ».
  - Fieldset legend « Pourquoi ? », with 52 px radio cards in `REPORT_REASONS` order:
    - « Ce récit me concerne »;
    - « Contenu inapproprié »;
    - « Pseudo inapproprié »;
    - « Réclamation abusive (jeton enregistré sans l'avoir reçu) » (R15), absent for `GIVER`;
    - « Autre ».
  - Label « Explique pourquoi tu signales », with a textarea (`maxLength` 1000, 3 rows).
  - Logged out only: label « Ton email », `type="email"`, placeholder « ton@email.fr ».
  - Button « Envoyer » (« Envoi… » while pending). Hint « Pour envoyer : {items}. », with the items « choisis un motif », « explique en quelques mots » and « indique ton email ».
  - Success state, which replaces the form:
    - « Merci, nous allons examiner ce signalement. »;
    - plus « Ce contenu est masqué en attendant notre vérification. » when `hidden`;
    - then the primary button « Fermer ».
  - Errors (`role="alert"`):
    - `limit` « Tu as atteint la limite de 5 signalements par jour. Réessaie demain. »;
    - `already` « Tu as déjà signalé ce contenu. »;
    - `notFound` « Ce contenu n'est plus visible. »;
    - other codes « Le signalement n'a pas pu être envoyé. Vérifie le formulaire. ».

- [ ] **Step 1: Tests**
  - `report-sheet.test.tsx` (`vi.mock("@/app/(main)/j/[code]/report-actions")`; jsdom lacks `showModal`, so stub `HTMLDialogElement.prototype.showModal/close`):
    - Logged out, « Envoyer » is disabled, and the hint reads « Pour envoyer : choisis un motif, explique en quelques mots et indique ton email. ».
    - Pick « Ce récit me concerne », type « Je suis Sophie, mon adresse apparaît. » and « sophie@mail.fr » → enabled. Submit → `reportAction` is called with `{ storyId: "s1", reason: "CONCERNS_ME", explanation: "Je suis Sophie, mon adresse apparaît.", email: "sophie@mail.fr" }`.
    - Resolving `{ ok: true, hidden: true }` shows both success sentences; `{ ok: true, hidden: false }` shows only the first.
    - `loggedIn` has no « Ton email » field, and the hint without email reads « Pour envoyer : choisis un motif et explique en quelques mots. ».
    - `authorRole: "GIVER"` shows 4 radios and no « Réclamation abusive ».
    - `{ error: "limit" }` shows the limit message.
  - `report-actions.test.ts` (mocks `@/server/reports`, `@/server/mail-queue`, `@/server/viewer-identity`, `@/server/current-user`, `@/lib/device`, `next-intl/server`):
    - `"x" as never` gives `invalid`, and `fileReport` is not called.
    - On a valid input with a user, `fileReport` gets `userEmail` = the user's email and `deviceId` from `getDeviceId`.
    - On `{ ok: true, hidden: true, mails: [m] }`, `sendInBackground([m])` is called and `{ ok: true, hidden: true }` is returned.
    - `{ ok: false, reason: "already" }` gives `{ error: "already" }`.
  - `history.test.tsx` (extended):
    - With `report={{ loggedIn: false }}`, a passage with a visible receiver story and a visible giver story shows 2 « Signaler » buttons.
    - A hidden receiver story without a giver story shows none.
    - A disputed passage shows none.
- [ ] **Step 2–4:** RED, implement, GREEN.
- [ ] **Step 5: Commit** `feat: add the Signaler sheet to every visible story`

### Task 5: Moderation read side — queue, record and histories

**Files:**
- Create: `src/server/moderation-queue.ts` (+ db test).

**Interfaces:**
- Consumes: the Task 1 schema, `editStory` (Task 2, in the test).
- Produces:
  - `type QueueTargetType = "STORY" | "PASSAGE" | "PSEUDONYM"`.
  - `queueKey(targetType: QueueTargetType, targetId: string): string` gives `` `${targetType}.${targetId}` ``.
  - `parseQueueKey(key: unknown): { targetType: QueueTargetType; targetId: string } | null`. It returns null for a non-string, an unknown type, or an id that is empty or longer than 64 characters.
  - `type QueueItem = { key: string; targetType: QueueTargetType; reason: ReportReasonKey; hidden: boolean; count: number; firstAt: Date; lastAt: Date; tokenCode: string; excerpt: { kind: "story"; text: string } | { kind: "pseudonym"; text: string } | { kind: "deleted" } }`:
    - `reason`: for a `STORY` group, the first present of `CONCERNS_ME`, `INAPPROPRIATE`, `OTHER`; for the others, the target's only reason.
    - `hidden`: `story.hidden`, `passage.disputed` or `holder.pseudonymMasked`, for the 3 types.
    - `excerpt.text` is cut at 80 characters with « … »; for a pseudonym, it is the original pseudonym.
  - `listQueue(): Promise<QueueItem[]>`: open reports grouped by target, sorted `hidden` first, then `firstAt` ascending.
  - `queueSummary(): Promise<{ count: number; oldest: Date | null }>`.
  - `type DecisionAction = "REJECT" | "HIDE" | "DELETE" | "MARK_DISPUTED" | "REPLACE_PSEUDONYM" | "DELETE_ACCOUNT"`.
  - `type AuthorLink = "ORIGIN" | "RECEIVER" | "GIVER" | "CURRENT_HOLDER"`.
  - `availableActions(ctx: { storyExists: boolean; passageDisputed: boolean; author: { pseudonym: string | null; masked: boolean; userId: string | null; isAdmin: boolean } }): Record<DecisionAction, boolean>`: the R6 « Enabled when » column, a pure function shared by `getReportRecord` and `decideReport` (Task 6). The author is anonymous when `pseudonym` and `userId` are both null.
  - `type ReportRecord`:
    ```ts
    {
      key: string; targetType: QueueTargetType; reason: ReportReasonKey; hidden: boolean; count: number;
      token: { code: string };
      passage: { id: string; date: string; locationLabel: string; disputed: boolean };
      content:
        | { kind: "story"; storyId: string; role: "ORIGIN" | "RECEIVER" | "GIVER"; text: string; editedAt: Date | null;
            versions: { text: string; createdAt: Date }[] } // oldest first
        | { kind: "deleted" };
      reports: { id: string; reason: ReportReasonKey; explanation: string; createdAt: Date; email: string;
                 reporterName: string | null; relation: ReporterRelation;
                 history: { total: number; accepted: number; rejected: number } }[]; // newest first
      author: { holderId: string; pseudonym: string | null; masked: boolean; account: { id: string; email: string } | null;
                links: AuthorLink[]; published: number;
                received: { createdAt: Date; reason: ReportReasonKey; status: "OPEN" | "REJECTED" | "ACCEPTED"; action: ModerationAction | null }[];
                disputedPassages: number };
      available: Record<DecisionAction, boolean>;
    }
    ```
  - `getReportRecord(key: string): Promise<ReportRecord | null>`: null when the key is malformed or has no open report. Field rules:
    - Context (`storyId`, `passageId`, `subjectHolderId`) comes from the oldest open report of the group.
    - `reporterName`: the reporter account's pseudonym, null without an account.
    - Reporter `history`: other reports with the same `reporterKey`, outside this group.
    - Author scope (R14): all holders of the account, or the single holder.
    - `published`: stories by the scope.
    - `received`: reports whose `subjectHolderId` is in the scope and outside this group, newest first, with their decision's action.
    - `disputedPassages`: passages received by the scope with `disputed: true`.
    - `links`: the role of `H` in the passage (`ORIGIN` / `RECEIVER` when `H` received it, `GIVER` when `H` gave it), plus `CURRENT_HOLDER` when `H` received the token's latest passage.
    - `available`: R6.

- [ ] **Step 1: Tests** (`moderation-queue.test.ts`, db). Fixture: the Task 3 token (Julien → Léo (account) → Nina), with reports inserted directly:
  - Ra: `CONCERNS_ME` on Léo's story, with the story hidden;
  - Rb, Rc: `INAPPROPRIATE` on Nina's story, by 2 people;
  - Rd: `PSEUDONYM_INAPPROPRIATE` on Julien's holder;
  - Rold: a `REJECTED` report by Rb's `reporterKey` on another token.

  Assertions only look at this fixture's keys:
  - **Queue:** `listQueue()` filtered to the fixture keys is `[Ra's key, then Rb/Rc's key and Rd's key in firstAt order]`. Ra's item has `hidden: true` and `reason: "CONCERNS_ME"`; Nina's item has `count: 2`; Julien's item has `excerpt: { kind: "pseudonym", text: "Julien" }`.
  - `queueSummary().count` ≥ 3.
  - **Availability:** `availableActions({ storyExists: false, passageDisputed: true, author: { pseudonym: null, masked: false, userId: null, isAdmin: false } })` gives only `REJECT: true`.
  - **Keys:** `parseQueueKey("STORY.abc")` gives `{ targetType: "STORY", targetId: "abc" }`. `parseQueueKey("PHOTO.abc")`, `parseQueueKey("STORY.")` and `parseQueueKey(42)` give `null`.
  - **Léo's record:**
    - `content.text` is the story text, and `author.account.email` is Léo's email.
    - `author.links` is `["RECEIVER"]`; Nina's record has `["RECEIVER", "CURRENT_HOLDER"]`; Julien's record has `["ORIGIN"]`.
    - `reports[0].relation` is as inserted, and `reporterName` is null for an email-only reporter.
    - `available` equals `{ REJECT: true, HIDE: true, DELETE: true, MARK_DISPUTED: true, REPLACE_PSEUDONYM: true, DELETE_ACCOUNT: true }`.
  - **Nina's record:** `reports` has length 2; the reporter history of Rb's author is `{ total: 1, accepted: 0, rejected: 1 }`.
  - **Edited after the report:** `editStory(LéoStory, LU, "Nouveau texte")` → the record shows `content.text` "Nouveau texte", `versions` has length 1 with the old text, and Ra is still open.
  - **Deleted by the author:** after `deleteStory(LéoStory, LU)`, the record has `content: { kind: "deleted" }`, HIDE and DELETE are false, REJECT is true, and the queue item excerpt is `{ kind: "deleted" }`.
  - **Masked author:** with Julien's holder masked, `available.REPLACE_PSEUDONYM` is false and `author.masked` is true.
  - **Admin author:** a story by an ADMIN account gives `DELETE_ACCOUNT` false.
  - **Author history:** Léo has an older `ACCEPTED` report decided with `HIDE` on another story → Léo's `author.received` holds 1 entry with `action: "HIDE"`, and `published` is 2.
  - Once all of a key's reports are `REJECTED`, `getReportRecord` gives `null`.
- [ ] **Step 2–4:** RED, implement, GREEN.
- [ ] **Step 5: Commit** `feat: build the moderation queue and detailed report records`

### Task 6: Moderation decisions — the 6 actions, restore, admin deletion, mails

**Files:**
- Create: `src/server/moderation.ts` (+ db test).
- Modify: `src/server/account-deletion.ts` (+ test): extract the transaction body.

**Interfaces:**
- Consumes: `parseQueueKey`, `availableActions`, `DecisionAction`, `QueueTargetType` (Task 5), `moderationMail` (Task 3), `MailMessage`.
- Produces:
  - `eraseAccountInTx(tx: Prisma.TransactionClient, userId: string, mode: DeletionMode): Promise<void>` holds the 3 steps of Lot 4. `deleteAccount` calls it and keeps its behaviour, admin check included.
  - `type DecisionResult = { ok: true; mails: MailMessage[] } | { ok: false; reason: "notFound" | "alreadyHandled" | "notApplicable" | "admin" }`.
  - `decideReport(key: string, action: DecisionAction, adminId: string, comment?: string | null, now?: Date): Promise<DecisionResult>`:
    1. `parseQueueKey` null → `notFound`.
    2. In one transaction: ``SELECT id FROM reports WHERE target_type = $1::report_target_type AND target_id = $2 AND status = 'OPEN' FOR UPDATE``. When nothing is locked: `alreadyHandled` if any report exists for the key, `notFound` otherwise.
    3. Read the context of the oldest locked report. If `availableActions(ctx)[action]` (Task 5) is false → `notApplicable`, and nothing is written.
    4. Apply R6 (Supprimer le compte: account → `eraseAccountInTx(tx, userId, "erase")`; pseudonym-only → R8). Capture before the change what the mails need: author email, locale and pseudonym, `tokenCode`, whether the story was hidden.
    5. Create `ModerationDecision { adminId, action, comment: comment?.trim() || null (max 500), targetType, targetId, tokenCode, subjectName: H.pseudonym }`. Set the locked reports to `status` (`REJECTED` for REJECT, else `ACCEPTED`), `decisionId` and `resolvedAt = now`.
    6. After commit, build the mails of R9. Reporter locale: the reporter account's locale when it still exists, else `Report.locale`. Values: `code`, and `decision` = the action.
  - `maskPseudonymInTx(tx, holderId: string): Promise<void>` and `unmaskPseudonymInTx(tx, holderId: string): Promise<void>`: the R7 scope.
  - `decideDirect(input: { action: "HIDE" | "RESTORE"; targetType: QueueTargetType; targetId: string }, adminId: string, now?: Date): Promise<DecisionResult>`:
    - `HIDE` only for `STORY`: `notApplicable` when the story is already hidden; otherwise it hides the story and sends the storyHidden mail to the account author.
    - `RESTORE`:
      - STORY → `hidden: false`;
      - PASSAGE → `disputed: false`;
      - PSEUDONYM → `unmaskPseudonymInTx`.
      - `notApplicable` when the target is already in that state.
    - The decision is logged with no report attached. Open reports on the target stay open.
  - `deleteUserByAdmin(userId: string, adminId: string, comment?: string | null): Promise<{ ok: true } | { ok: false; reason: "notFound" | "admin" }>`: it logs `DELETE_ACCOUNT` with `subjectName` = the account's pseudonym, then runs `eraseAccountInTx(…, "erase")` in the same transaction.

- [ ] **Step 1: Tests** (`moderation.test.ts`, db, `vi.mock("@/lib/app-url", () => ({ getAppUrl: () => "https://ricochet.test" }))`). Fixture: the Task 5 token. Reports are filed through `fileReport`, so automatic hiding is real.
  - **Rejeter** on Ra (Léo's story auto-hidden; the reporter was logged out with locale `en`):
    - `ok`, and the story is visible.
    - Ra is `REJECTED` with `decisionId` and `resolvedAt`.
    - The decision has `action: "REJECT"`, `tokenCode` = T's code and `subjectName: "Léo"`.
    - `mails` is exactly 1: to the reporter, subject « Your report has been reviewed ».
  - **Masquer** on an auto-hidden story: the story stays hidden, the reports are `ACCEPTED`, and the only mail is the reporter's « Ton signalement a été traité », whose text contains « le contenu est masqué » (no author mail, R9).
  - **Masquer** on Nina's visible story (2 INAPPROPRIATE reports) with an account author: hidden; 3 mails (2 reporters, 1 author « Ton récit a été masqué »).
  - **Supprimer:** the story and its versions are gone; the reports still exist with `storyId: null` and `ACCEPTED`; the author mail is « Ton récit a été supprimé ».
  - **Marquer contesté** on an `ABUSIVE_CLAIM` key: `passage.disputed` is true; `getTokenView` shows the passage with every story `{ hidden: true }`; the passage's receiver account gets « Ton passage a été marqué comme contesté ».
  - **Remplacer le pseudo:**
    - On Léo (account): `user.pseudonymMasked` and every holder of Léo are true; the mail is « Choisis un nouveau pseudo »; the decision's `subjectName` is "Léo".
    - On Julien (pseudonym only), whose browser also holds « Julien » on token T2 and « Autre » on token T3: both « Julien » holders are masked; « Autre » is not.
  - **Supprimer le compte:**
    - Léo → the user row is gone, Léo's stories are gone, the holders are anonymised, and `decision.subjectName` is "Léo".
    - Julien (pseudonym only) → the stories of Julien's browser holders are gone, and those holders have `pseudonym: null` and `browserToken: null`.
    - An ADMIN author → `notApplicable`, and nothing changes.
  - **Unavailable action:** Masquer after the author deleted the story → `notApplicable`, and the reports stay `OPEN`.
  - **Two at once:** `Promise.all([decideReport(k, "HIDE", A1), decideReport(k, "REJECT", A2)])` → exactly one `ok` and one `alreadyHandled`; 1 decision row for the key's reports.
  - **Bad keys:** `decideReport("STORY.unknown", "HIDE", A)` → `notFound`; `"nope"` → `notFound`.
  - **decideDirect:**
    - RESTORE PASSAGE on a disputed passage → `disputed: false`, and a decision row with 0 reports.
    - RESTORE on a visible story → `notApplicable`.
    - HIDE STORY → hidden, plus the author mail.
    - RESTORE PSEUDONYM on Léo → user and holders unmasked.
  - **deleteUserByAdmin:** on an ADMIN → `admin`; on a USER → gone, and a decision `DELETE_ACCOUNT` with `subjectName`.
  - `account-deletion.test.ts`: the existing tests still pass unchanged.
- [ ] **Step 2–4:** RED, implement, GREEN.
- [ ] **Step 5: Commit** `feat: apply moderation decisions with a log and notify reporters and authors`

### Task 7: Admin shell and Signalements — desktop and mobile

**Files:**
- Create:
  - `src/app/admin/admin-nav.tsx` (client, `usePathname`).
  - `src/app/admin/reports/page.tsx`, `queue-list.tsx`, `report-record.tsx`, `decision-buttons.tsx` (client).
  - `src/app/admin/reports/actions.ts` (+ `actions.test.ts`).
- Modify:
  - `src/app/admin/layout.tsx`: it is guarded with `/admin/reports`, computes the count with `queueSummary()`, and widens the main area to `max-w-[1200px]`; the tokens page keeps its own 640 px column.
  - `src/app/admin/page.tsx` → `redirect("/admin/reports")`.
  - `e2e/admin.spec.ts`: `/admin` now lands on `/admin/reports`.
  - `messages/*.json` (`admin.nav`, `admin.reports`, `admin.actions`).

**Interfaces:**
- Consumes: `listQueue`, `queueSummary`, `getReportRecord`, `ReportRecord`, `DecisionAction` (Task 5), `decideReport` (Task 6), `sendInBackground` (Task 3), `requireAdminPage`, `isAdminUser`, `getCurrentUser`.
- Produces:
  - `decideReportAction(key: string, action: DecisionAction, comment?: string): Promise<{ ok: true; next: string | null } | { error: "forbidden" | "invalid" | "notFound" | "alreadyHandled" | "notApplicable" | "admin" }>`:
    - The guard comes first.
    - `invalid` when `key` is not a string, `action` is not one of the 6, or `comment` is not a string of at most 500 characters.
    - On ok: `sendInBackground(mails)`, then `next` = the key of the first `listQueue()` item.
  - `<AdminNav count={n} />`:
    - From `lg` up: a vertical side menu. Below `lg`: a horizontal scrolling tab row.
    - Items: « Signalements » with the count pill, then « Jetons », « Utilisateurs », « Journal », linking to `/admin/reports`, `/admin/tokens`, `/admin/users` and `/admin/log`.
    - `aria-current="page"` on the active item (prefix match).
- Screen `/admin/reports?item=<key>` (`Admin.dc.html` and `AdminMobile.dc.html`):
  - `selected` = `item` when it is in the queue, else the first item.
  - **Queue (`QueueList`):**
    - h2 « Signalements »; cards with the reason label, the « Masqué » badge when `hidden`, the date, the excerpt (« « {text} » », « Pseudo « {text} » » or « Ce récit n'existe plus. »), and « {code} · {count, plural, one {# signalement} other {# signalements}} ».
    - Each card links to `?item=<key>`; on desktop, the selected one gets a terracotta border and `aria-current="true"`.
    - The date is `format.relativeTime` under 48 h, else `{ day: "numeric", month: "short" }`.
  - **Visibility:**
    - With `item`, the list is `hidden lg:block` and the record `block`.
    - Without `item`, the list is `block` and the record `hidden lg:block`.
    - With an empty queue: « Aucun signalement en attente. » and no record.
  - **Record (`ReportRecord`):**
    - Mobile header: a back link « Signalements » (to `/admin/reports`) and the position « {index} sur {total} ».
    - Title: the reason label, the pill « Masqué automatiquement » when `hidden`, and « {count} · {date} ».
    - **Contenu signalé:**
      - the where line:
        - `ORIGIN` « Récit d'origine de {name} · {date} · {place} · jeton {code} »;
        - `RECEIVER` « Récit de {name} · {date} · {place} · jeton {code} »;
        - `GIVER` « Mot de {name}, qui a donné le jeton · {date} · {place} · jeton {code} »;
        - for `PSEUDONYM` and `PASSAGE` targets, « Passage du {date} · {place} · jeton {code} »;
      - then the text in « », or « Pseudo affiché : « {pseudonym} » » for a `PSEUDONYM` target, or « Ce récit n'existe plus. »;
      - then « modifié le {date} » and the section « Versions précédentes » (one line per version: date, then the text).
    - **Explication:** « « {explanation} » » for each report, newest first.
    - **Qui signale** (one block per report):
      - name: « {name} · compte » or « Sans compte »;
      - the email;
      - relation: `CURRENT_HOLDER` « Détenteur actuel du jeton », `FORMER_HOLDER` « Ancien détenteur du jeton », `INVOLVED` « Impliqué dans ce passage », `SCAN` « Simple scan du jeton »;
      - history: « Premier signalement » when `total` is 0, otherwise `{total, plural, one {# autre signalement} other {# autres signalements}} : {accepted, plural, =0 {aucun accepté} one {# accepté} other {# acceptés}}, {rejected, plural, =0 {aucun rejeté} one {# rejeté} other {# rejetés}}`.
    - **Auteur du contenu:**
      - name: « {name} · compte », « {name} · pseudo sans compte » or « Un détenteur anonyme ». When masked, add « · pseudo masqué ». With an account, the email follows.
      - links, joined by « · »: `ORIGIN` « Premier détenteur », `RECEIVER` « Receveur de ce passage », `GIVER` « Donneur de ce passage », `CURRENT_HOLDER` « Détenteur actuel ».
      - published: `{count, plural, =0 {Aucun récit publié} one {# récit publié} other {# récits publiés}}`.
      - received: « Aucun autre signalement reçu », or `{total, plural, one {# signalement reçu} other {# signalements reçus}}, {hidden, plural, =0 {aucun masquage} one {# masquage} other {# masquages}}`, followed by a `<details>` « Voir le détail » listing « {date} · {reason} · {decision} ».
      - `{count, plural, one {# passage contesté} other {# passages contestés}}` when > 0.
  - **Actions (`DecisionButtons`):**
    - Labels: « Rejeter », « Masquer », « Supprimer », « Marquer contesté », « Remplacer le pseudo », « Supprimer le compte ». `disabled` follows `available`.
    - From `lg` up: all 6 under the record.
    - Below `lg`:
      - the other 4 sit in the record;
      - « Rejeter » (soft) and « Masquer » (primary) sit in a bar `fixed inset-x-0 bottom-0 lg:hidden`, and the record gets bottom padding so it can scroll past the bar.
    - « Supprimer » and « Supprimer le compte » first show:
      - « Confirmer : {action} » (error-styled);
      - the field « Note pour le journal (facultatif) »;
      - « Annuler ».
    - While pending, every button is disabled.
    - On ok: `router.push(next ? "/admin/reports?item=" + next : "/admin/reports")` and `router.refresh()`.
    - Errors (`role="alert"`):
      - `alreadyHandled` « Ce signalement a déjà été traité. »;
      - `notApplicable` « Cette action n'est plus possible sur ce contenu. »;
      - `admin` « Un compte admin ne peut pas être supprimé. »;
      - any other « L'action n'a pas pu être appliquée. Réessaie. ».

- [ ] **Step 1: Tests**
  - `reports/actions.test.ts` (mocks `@/server/current-user`, `@/server/moderation`, `@/server/moderation-queue`, `@/server/mail-queue`):
    - A USER → `{ error: "forbidden" }`, and `decideReport` is not called. No user → `forbidden`.
    - ADMIN with `action: "BURN" as never` → `invalid`; a 501-character comment → `invalid`.
    - ADMIN ok with `mails: [m]` → `sendInBackground([m])`, and `next` = the first remaining key.
    - `{ ok: false, reason: "alreadyHandled" }` → `{ error: "alreadyHandled" }`.
  - `e2e/admin.spec.ts` (extended): logged out, `/admin/reports` → `/login?next=%2Fadmin%2Freports`; as `user@…`, `/admin/reports` gives status 404; as admin, `/admin` → URL `/admin/reports`.
- [ ] **Step 2–4:** RED, implement, GREEN (`npm test && npm run test:e2e -- admin`).
- [ ] **Step 5: Commit** `feat: add the admin moderation queue and record on desktop and mobile`

### Task 8: Admin Jetons, Utilisateurs and Journal

**Files:**
- Create:
  - `src/server/admin-views.ts` (+ db test).
  - `src/app/admin/tokens/search-form.tsx`, `src/app/admin/tokens/[code]/page.tsx` and `actions.ts`.
  - `src/app/admin/users/page.tsx`, `src/app/admin/users/[id]/page.tsx` and `actions.ts`.
  - `src/app/admin/log/page.tsx`.
  - Tests: `src/app/admin/tokens/[code]/actions.test.ts`, `src/app/admin/users/[id]/actions.test.ts`.
- Modify: `src/app/admin/tokens/page.tsx` (search form above the batches), `e2e/admin.spec.ts`, `messages/*.json`.

**Interfaces:**
- Consumes: `decideDirect`, `deleteUserByAdmin` (Task 6), `queueKey` (Task 5), `normalizeTokenCode`, the guards.
- Produces:
  - `type AdminHolder = { id: string; pseudonym: string | null; masked: boolean; account: { id: string; email: string } | null }`.
  - `type AdminTokenView = { code: string; passages: { id: string; type: PassageType; date: string; locationLabel: string; disputed: boolean; receiver: AdminHolder; giver: AdminHolder | null; stories: { id: string; role: StoryRole; text: string; hidden: boolean; editedAt: Date | null; versions: { text: string; createdAt: Date }[]; openReportKey: string | null }[] }[] }`:
    - passage order as `getTokenView` (newest first, origin last);
    - `openReportKey` = `queueKey("STORY", id)` when that key has an open report.
  - `getAdminTokenView(code: string): Promise<AdminTokenView | null>` (canonical code).
  - `searchUsers(q: string): Promise<{ id: string; email: string; pseudonym: string; role: "USER" | "ADMIN"; createdAt: Date }[]>`: `[]` when `q.trim()` is shorter than 2 characters; otherwise a case-insensitive `contains` on email or pseudonym, `take: 20`, newest first.
  - `getAdminUser(id: string): Promise<{ id; email; pseudonym; pseudonymMasked; role; emailVerified; createdAt; tokens: { code: string; current: boolean }[]; stories: { id: string; code: string; role: StoryRole; text: string; hidden: boolean; versions: number }[]; reportsFiled: { createdAt: Date; reason: ReportReasonKey; status: ReportStatus; tokenCode: string }[]; reportsReceived: { createdAt: Date; reason: ReportReasonKey; status: ReportStatus; tokenCode: string; key: string }[] } | null>`.
  - `type DecisionRow = { id: string; createdAt: Date; adminName: string; action: ModerationAction; tokenCode: string | null; subjectName: string | null; reportCount: number; comment: string | null }`.
  - `listDecisions(page: number, pageSize = 50): Promise<{ rows: DecisionRow[]; hasMore: boolean }>`: newest first; a page < 1 or non-integer counts as 1.
  - Actions (each one guarded first, returning `{ error: "forbidden" }`):
    - `directDecisionAction(input: { action: "HIDE" | "RESTORE"; targetType: QueueTargetType; targetId: string }): Promise<{ ok: true } | { error: "forbidden" | "invalid" | "notFound" | "notApplicable" }>`: it calls `sendInBackground` with the mails.
    - `deleteUserAction(userId: string, comment?: string): Promise<{ error: "forbidden" | "invalid" | "notFound" | "admin" }>`: on ok, `redirect("/admin/users")`.
- Screens (every page has `dynamic = "force-dynamic"` and `requireAdminPage`):
  - `/admin/tokens`:
    - The form « Rechercher un jeton » (placeholder « 4F7K-2QXM-H8TB », button « Rechercher »), a GET to `/admin/tokens?code=`.
    - The page normalises the code: when the token exists, `redirect("/admin/tokens/<code>")`; otherwise it shows « Aucun jeton avec cet identifiant. ».
    - The batches stay below.
  - `/admin/tokens/[code]` (`notFound()` when unknown):
    - h1 = the code; one card per passage: « {date} · {place} », then the receiver.
    - Holder names show the original pseudonym, or « Un détenteur anonyme ». Badges: « · compte » with the email, « Pseudo masqué ».
    - « Passage contesté » with the button « Rétablir » (RESTORE PASSAGE).
    - Each story shows its **full text, even when hidden**, with:
      - the badge « Masqué » and the button « Rétablir », or the button « Masquer »;
      - « modifié le {date} » and « Versions précédentes »;
      - « Voir le signalement » to `/admin/reports?item=<key>` when `openReportKey` is set.
    - A masked holder gets « Rétablir le pseudo » (RESTORE PSEUDONYM).
  - `/admin/users?q=`:
    - The form « Rechercher un compte » (placeholder « Email ou pseudo »).
    - Rows « {pseudonym} · {email} », with the « Admin » pill for admins, linking to `/admin/users/<id>`.
    - « Aucun compte trouvé. » when q has ≥ 2 characters and there is no result.
  - `/admin/users/[id]`:
    - h1 = the pseudonym (plus « · pseudo masqué »), then the email, « Compte créé le {date} », and « Adresse non confirmée. » when relevant.
    - Sections « Jetons » (code links to the admin token page, « en ce moment » when `current`), « Récits » (text, « Masqué », `{versions, plural, =0 {} one {# version précédente} other {# versions précédentes}}`), « Signalements faits » and « Signalements reçus » (each « {date} · {reason} · {status} », status labels « En attente » / « Rejeté » / « Accepté »; received ones link to the record while open).
    - « Supprimer le compte », with the same confirmation and note as Task 7; hidden for admin accounts.
  - `/admin/log`:
    - h1 « Journal ».
    - Rows « {date and time} · {adminName} · {action} », then « jeton {code} » / « {subjectName} » / `{reportCount, plural, =0 {} one {# signalement} other {# signalements}}`, then the comment in italics.
    - Action labels: `REJECT` « Rejeté », `HIDE` « Masqué », `DELETE` « Supprimé », `MARK_DISPUTED` « Marqué contesté », `REPLACE_PSEUDONYM` « Pseudo remplacé », `DELETE_ACCOUNT` « Compte supprimé », `RESTORE` « Rétabli ».
    - « Décisions plus anciennes » links to `?page=n+1` when `hasMore`.
    - Empty: « Aucune décision pour l'instant. ».

- [ ] **Step 1: Tests**
  - `admin-views.test.ts` (db):
    - **Token view:** with a hidden story, a masked receiver and a disputed passage, `getAdminTokenView` returns the hidden story's full text with `hidden: true`, the receiver's original pseudonym with `masked: true`, `disputed: true`, and 1 version after one edit. `openReportKey` is set for a story with an open report and `null` after it is rejected.
    - **Search:** `searchUsers("a")` gives `[]`. `searchUsers("<salt>")` finds a user by email substring, and `searchUsers(<pseudonym in another case>)` finds them by pseudonym.
    - **User page:** `getAdminUser` lists the user's token as `current: true`; `reportsFiled` holds a report they filed while logged in; `reportsReceived` holds a report on their story.
    - **Log:** after 3 decisions by admin A, `listDecisions(1, 2)` gives 2 rows (newest first, `adminName` = A's pseudonym) and `hasMore: true`; `listDecisions(0)` behaves like page 1.
  - `tokens/[code]/actions.test.ts`: USER → `forbidden`, and `decideDirect` is not called; `{ action: "PURGE" }` → `invalid`; ADMIN ok → `sendInBackground` is called.
  - `users/[id]/actions.test.ts`: USER → `forbidden`; `deleteUserByAdmin` resolving `admin` → `{ error: "admin" }`.
  - `e2e/admin.spec.ts` (extended):
    - Logged out, `/admin/tokens/E2EA-VYGE-3333` → login redirect.
    - As `user@…`: `/admin/tokens/E2EA-VYGE-3333`, `/admin/users` and `/admin/log` each give 404.
    - As admin: searching « e2ea vyge 3333 » lands on `/admin/tokens/E2EA-VYGE-3333`; searching « E2E » on Utilisateurs lists `user@e2e.ricochet.test`.
- [ ] **Step 2–4:** RED, implement, GREEN.
- [ ] **Step 5: Commit** `feat: add admin token lookup, user accounts and the moderation log`

### Task 9: Scheduler and daily admin recap

**Files:**
- Create:
  - `src/server/scheduler/time.ts` (+ test), `src/server/scheduler/run.ts` (+ db test), `src/server/scheduler/start.ts` (+ test), `src/server/scheduler/jobs.ts`.
  - `src/server/admin-recap.ts` (+ test).
  - `src/instrumentation.ts` (+ `src/instrumentation.test.ts`).
- Modify:
  - `prisma/schema.prisma`: model `JobRun` (`id`, `job String`, `runKey String @map("run_key")`, `startedAt DateTime @default(now()) @map("started_at")`, `finishedAt DateTime? @map("finished_at")`), with `@@unique([job, runKey])` and `@@map("job_runs")`. Migration `job_runs`.
  - `playwright.config.ts`: `process.env.SCHEDULER_DISABLED ??= "1"` next to `MAIL_OUTBOX_DIR`.
  - `.github/workflows/ci.yml`: `SCHEDULER_DISABLED: "1"` in the job env of both jobs.
  - `.env.example`: a commented `# SCHEDULER_DISABLED=1`, which turns off the daily emails.

**Interfaces:**
- Consumes: `queueSummary` (Task 5), `moderationMail` (Task 3), `sendMail`, `todayInParis`.
- Produces:
  - `type Slot = { hour: number; minute: number; dayOfMonth?: number }`.
  - `nextRunAt(now: Date, slot: Slot, timeZone = "Europe/Paris"): Date`: the first instant **strictly after** `now` whose wall-clock time in `timeZone` is the slot.
    - Daily, or monthly when `dayOfMonth` is set.
    - The UTC offset comes from `Intl.DateTimeFormat(…, { timeZoneName: "longOffset" })`, computed at the candidate instant and corrected once more for DST.
  - `previousRunAt(now: Date, slot: Slot, timeZone = "Europe/Paris"): Date`: the last slot instant ≤ `now`.
  - `slotKey(at: Date, slot: Slot): string`: `todayInParis(at)` (`YYYY-MM-DD`) for daily, `YYYY-MM` for monthly.
  - `type ScheduledJob = { name: string; slot: Slot; run(now: Date): Promise<void> }`, and `JOBS: ScheduledJob[] = [{ name: "admin-recap", slot: { hour: 8, minute: 0 }, run: sendAdminRecap }]`. Lot 7 adds `token-of-the-month`.
  - `runJobOnce(job: ScheduledJob, runKey: string, now: Date): Promise<"ran" | "skipped" | "failed">`:
    - It inserts `JobRun`; a P2002 conflict gives `skipped`.
    - It runs the job and sets `finishedAt`.
    - When the job throws, it deletes the row, logs `[scheduler] <name> failed`, and returns `failed`.
  - `MAX_TIMER_MS = 6 * 3_600_000`.
  - `startScheduler(jobs: ScheduledJob[] = JOBS, clock: { now(): Date; setTimeout: typeof setTimeout } = { now: () => new Date(), setTimeout }): () => void`:
    - For each job: catch up with `runJobOnce(job, slotKey(previousRunAt(now)), now)`.
    - Then arm a timer for `min(nextRunAt(now) - now, MAX_TIMER_MS)`. When it fires: if the slot is reached, `runJobOnce` with that slot's key, then re-arm; otherwise just re-arm.
    - Timers are `unref()`'d. It returns a stop function that clears every timer.
  - `register()` in `src/instrumentation.ts`:
    - It returns at once when `process.env.NEXT_RUNTIME !== "nodejs"`, `SCHEDULER_DISABLED === "1"`, `NEXT_PHASE === "phase-production-build"`, or `globalThis.__ricochetScheduler` is already set.
    - Otherwise it sets the flag, then `await import("./server/scheduler/start")` and calls `startScheduler()`.
  - `admin-recap.ts`:
    - `listAdminRecipients(): Promise<Recipient[]>`: users with role ADMIN.
    - `buildAdminRecap(summary: { count: number; oldest: Date | null }, admins: Recipient[]): Promise<MailMessage[]>`: `[]` when `count` is 0. Otherwise one `adminRecap` mail per admin, with `values: { count, date }` (date = `oldest`, formatted `{ day: "numeric", month: "long" }` in the admin's locale, Europe/Paris) and the link `/admin/reports`.
    - `sendAdminRecap(now: Date): Promise<void>`: builds the mails, then sends them one by one, awaited. A failure is logged and the next mail still goes. It throws only when every mail failed, so `runJobOnce` retries at the next start.

- [ ] **Step 1: Tests**
  - `time.test.ts`, with slot 08:00:
    - `nextRunAt(2026-12-14T06:59:00Z)` gives `2026-12-14T07:00:00Z`.
    - `nextRunAt(2026-12-14T07:00:00Z)` gives `2026-12-15T07:00:00Z` (strictly after).
    - `nextRunAt(2026-07-01T05:00:00Z)` gives `2026-07-01T06:00:00Z` (summer time).
    - Spring DST: `nextRunAt(2026-03-28T08:00:00Z)` gives `2026-03-29T06:00:00Z`.
    - Autumn DST: `nextRunAt(2026-10-24T07:00:00Z)` gives `2026-10-25T07:00:00Z`.
    - `previousRunAt(2026-12-14T08:00:00Z)` gives `2026-12-14T07:00:00Z`; `previousRunAt(2026-12-14T06:00:00Z)` gives `2026-12-13T07:00:00Z`.
    - Monthly `{ hour: 8, minute: 0, dayOfMonth: 1 }`: `nextRunAt(2026-12-14T10:00:00Z)` gives `2027-01-01T07:00:00Z`; `slotKey` of that instant is `"2027-01"`.
    - Daily `slotKey(2026-12-14T23:30:00Z)` is `"2026-12-15"` (Paris date).
  - `run.test.ts` (db, job name `test-<salt>`):
    - Twice with the same key → `"ran"` then `"skipped"`, and `run` is called once.
    - `Promise.all` of 2 → `run` is called once.
    - A job that throws → `"failed"`, no row remains, and the next call → `"ran"`.
  - `start.test.ts` (`vi.mock("./run")`, fake clock at `2026-12-14T08:00:00Z` = 09:00 Paris, injected `setTimeout` spy):
    - `runJobOnce` is called at once with key `"2026-12-14"` (catch-up).
    - The armed delay is `MAX_TIMER_MS` (the next slot is 23 h away).
    - At 06:59 UTC, the delay is 60 000 ms.
    - The stop function clears the timer.
  - `admin-recap.test.ts`:
    - `buildAdminRecap({ count: 0, oldest: null }, [a])` gives `[]`.
    - With `{ count: 2, oldest: 2026-12-12T10:00Z }` and admins fr and en: 2 mails; the FR subject is « Ricochet : 2 signalements en attente », its text contains « 12 décembre » and `https://ricochet.test/admin/reports` (`getAppUrl` mocked); the EN subject is « Ricochet: 2 reports pending ».
  - `instrumentation.test.ts` (`vi.mock("./server/scheduler/start")`, env reset per test):
    - With `NEXT_RUNTIME=nodejs` and `SCHEDULER_DISABLED=1` → not called.
    - With `NEXT_RUNTIME=edge` → not called.
    - With `NEXT_PHASE=phase-production-build` → not called.
    - With `nodejs` only → called once, even after `register()` runs twice.
- [ ] **Step 2–4:** RED, implement plus `npx prisma migrate dev --name job_runs`, then GREEN. Then `npm run build && npm run start:standalone` with `SCHEDULER_DISABLED` unset: the log shows no error, and `job_runs` gets an `admin-recap` row for today's key once 08:00 Paris has passed.
- [ ] **Step 5: Commit** `feat: add the in-process scheduler and the daily admin recap email`

### Task 10: End-to-end moderation journey, docs and progress

**Files:**
- Create: `e2e/moderation.spec.ts`.
- Modify:
  - `e2e/fixtures/seed.ts`:
    - token `E2EA-RPRT-7777` (export `REPORT_CODE`), with three passages:
      1. origin by holder « Julien » (pseudonym only, its own random browser hash), story « Je lance cette chaîne pour remercier tous ceux qui m'ont aidé. »;
      2. receiver « Léo » attached to the user `author@e2e.ricochet.test` (export `E2E_AUTHOR`, password `e2e-author-password`, pseudonym « Léo », locale fr), story « Ma voisine Sophie, au 12 de notre rue, a gardé mon chien. »;
      3. receiver « Nina » (pseudonym only), story « Trouvé sur Internet, je le prends ! ».
    - `clean` first runs `DELETE FROM moderation_decisions WHERE admin_id IN (SELECT id FROM users WHERE email LIKE '%@e2e.ricochet.test')`, then its current deletes. Reports go with the passages (cascade).
  - `docs/deploiement.md`:
    - a section « Planificateur » (§ after « 5. Démarrer »):
      - every day at 08:00 (Paris time), each admin gets an email when reports wait;
      - `SCHEDULER_DISABLED=1` turns it off;
      - restarts never send it twice (table `job_runs`);
      - in Lot 7, the « jeton du mois » runs on the 1st;
    - « Espace admin »: `/admin` opens « Signalements »; the four tabs.
  - `CLAUDE.md`: « 5. Modération : **terminé** » and « 6. Notifications : **à démarrer** ».

- [ ] **Step 1: e2e `moderation.spec.ts`** (reporter email `reporter-<random>@e2e.ricochet.test`; one context per actor)
  1. **Reporter** (logged out, 390×844) opens `/j/E2EA-RPRT-7777?scan=1`.
     - In Léo's card, click « Signaler ». The dialog « Signaler ce contenu » shows « Envoyer » disabled, with « Pour envoyer : choisis un motif, explique en quelques mots et indique ton email. ».
     - Choose « Ce récit me concerne », the explanation « Je suis Sophie, mon adresse apparaît. » and the email → « Envoyer ».
     - The dialog shows « Merci, nous allons examiner ce signalement. » and « Ce contenu est masqué en attendant notre vérification. ».
     - « Fermer » → Léo's card shows « Ce récit a été masqué par la modération. » and no « Signaler ».
  2. `waitForMail("author@e2e.ricochet.test", "Ton récit a été masqué")`.
  3. The reporter also files:
     - « Pseudo inapproprié » from Julien's origin card, with « Ce pseudo n'a rien à faire ici. »;
     - « Réclamation abusive (jeton enregistré sans l'avoir reçu) » from Nina's card, with « J'ai toujours ce jeton dans ma poche. ».
     - Each one shows « Merci, nous allons examiner ce signalement. » only.
  4. **Admin on desktop** (1280×800) logs in as `admin@…`, then `/admin` → `/admin/reports`.
     - The side menu shows « Signalements » with a number.
     - The first queue card contains « Ce récit me concerne » and « Masqué » (hidden first).
     - Click the card containing « Pseudo inapproprié » and `E2EA-RPRT-7777`: the record shows « Pseudo affiché : « Julien » », the reporter email, « Simple scan du jeton » and « Julien · pseudo sans compte ».
     - Click « Remplacer le pseudo »: the card is gone from the queue.
     - Open the « Réclamation abusive » card of `E2EA-RPRT-7777` → « Marquer contesté ».
  5. **Admin on a phone** (new context, 390×844), logged in, `/admin/reports`:
     - The horizontal tabs show « Signalements », « Jetons », « Utilisateurs » and « Journal ».
     - Tap the card « Ce récit me concerne » of `E2EA-RPRT-7777`: the URL has `?item=`, the record shows `/1 sur \d+/` and « Masqué automatiquement ».
     - « Masquer » is in the viewport while « Supprimer » is lower in the record. Tap « Masquer ».
     - Back on the list, no card for `E2EA-RPRT-7777` remains.
  6. The **reporter** reloads `/j/E2EA-RPRT-7777?scan=1`:
     - « Pseudo masqué » on the origin card, and the page has no « Julien »;
     - « Passage contesté » on Nina's card, with no « Trouvé sur Internet »;
     - Léo's card still shows « Ce récit a été masqué par la modération. ».
  7. `waitForMail(reporter, "Ton signalement a été traité")`.
  8. **Desktop admin:**
     - « Journal » shows « Pseudo remplacé », « Marqué contesté » and « Masqué », each with « jeton E2EA-RPRT-7777 ».
     - « Jetons », search « e2ea rprt 7777 »: the page shows Léo's full text « Ma voisine Sophie… » with « Masqué ». Click « Rétablir ».
     - The reporter reloads: Léo's text is visible again. The Journal shows « Rétabli ».
- [ ] **Step 2:** Everything green locally: `npm run lint && npm run typecheck && npm test && npm run test:e2e && npm run build`.
- [ ] **Step 3: Commit** `test: add end-to-end moderation journey and update progress`

**Lot done when:** a reported content is handled end to end by an admin, on desktop and on phone, as shown by `moderation.spec.ts`.
