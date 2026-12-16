# Lot 6 : Notifications — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A logged-in person hears about the tokens that passed through their hands. Every new passage, a giver's version, a hidden story and a handled report land in a notification centre, with a dot on the « Notifications » tab. For each token, they can also turn on a push notification (installed PWA, Web Push) and/or an email, and turn the email off in one click from the email. This lot also closes the Lot 4 and Lot 5 follow-ups: scheduler hardening, a nightly purge, the old-address notice on email change, the « nouveau passage » badge written on GET, and the array transactions.

**Architecture:**
- **Notifications are rows; alerts are deliveries.** A `Notification` row stores only `type`, `targetType` and `targetId`. The centre renders its text from live data, so a masked pseudonym, a hidden story or a disputed passage is never frozen into a row. Push and email are sent once, and their content never carries a pseudonym or story text (R4).
- **Fan-out after commit.** `claimToken` and `addGiverStory` return the passage id. The server action hands `planNewPassage` / `planGiverVersion` to `notifyInBackground` (Next `after()`). The plan is a pure description (`{ notifications, pushes, mails }`); `deliverPlan` writes the rows, sends the pushes (4 at a time) and the mails (one by one), and never throws. Moderation rows (`STORY_HIDDEN`, `REPORT_RESOLVED`) are written inside the decision transaction, which holds no token lock.
- **Push is optional at runtime.** `VAPID_*` variables are read on the server at request time, and the public key reaches the client as a prop (the image is built in CI without keys). With no keys, every push control is hidden. `PUSH_OUTBOX_DIR` swaps the sender for a JSON outbox, like `MAIL_OUTBOX_DIR`.
- **The service worker does push only.** `public/sw.js` has a `push` handler and a `notificationclick` handler, and no `fetch` handler (no cache, so authenticated pages are never cached). It is registered only when someone turns push on.

**Tech Stack:** Next.js 16 App Router (server actions, `after()`, `app/manifest.ts`, `icon.tsx` with `ImageResponse`), Prisma 7 + PostgreSQL 17, `web-push` (new), next-intl 4 (`createTranslator` for emails and push), Vitest + Testing Library, Playwright (`context.serviceWorkers()`).

**Spec:** `docs/conception.md`, sections 5.6, 6.7, 6.8, 6.9, 7, 8 (Utilisateur connecté), 9, 10, 12, 14.0, 14.1 (« Cas particuliers »: Détenteur sans compte, Push indisponible sur iPhone), 14.4, 14.6, 14.7, 14.12 and 15 (Lot 6). Mockups: `docs/maquettes/Notifications.dc.html`, `MesJetons.dc.html`, `Compte.dc.html` (section « Notifications »), `Main.dc.html` (« Suivre son voyage », states actuel/ancien) and `Confirmation.dc.html` (connected block).

## Global Constraints

- All Lot 1 to Lot 5 constraints still hold:
  - Code and commits in English. UI in French (tutoiement) and English. No hard-coded UI text, and the parity test `src/i18n/messages.test.ts` passes.
  - Mobile first at 390 px, with the palette and shapes of `src/app/globals.css`. No versioned secret.
  - Every greyed-out control that blocks an action has one sentence that says why (`SubmitHint` style). Apart from that, no explanation text.
  - Server functions take the user id from `getCurrentUser()`, never from client input. Mutations only happen in server actions.
  - DB tests: `describe.skipIf(!process.env.DATABASE_URL)`, random salt, cleanup in `afterAll`, never a global count.
  - Each schema change is its own migration (`npx prisma migrate dev --name <name>`, dev database on localhost:5434). Never start, stop or change Docker containers.
- **One new dependency:** `web-push` (plus `@types/web-push` in devDependencies). Nothing else.
- Texts are copied **word for word** from the mockups and from spec 14.1 / 14.12. This plan gives the copy that neither has. Every new text also gets an English translation.
- **Alerts are off by default** (spec 6.8). The mockup's push switch, which starts on in state « actuel », is overridden.
- Push payloads, alert emails and the centre's data never contain a story text. Push and email never contain a pseudonym (R4).
- Emails and push go out in the recipient's `User.locale`, with links built from `getAppUrl()`. A token link is always `/j/<code>`, **never** with `?scan=1`.
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` and `PUSH_OUTBOX_DIR` are read from `process.env` at runtime. Never use `NEXT_PUBLIC_*` for them.
- Not in this lot:
  - Lot 7: the « Jeton du mois » job (it plugs into the hardened `JOBS`), the legal pages (they must list the notification retention and the push services as third parties), accessibility pass.
  - V2: digest emails, `pushsubscriptionchange`, offline pages.

## Rulings (made before execution)

- **R1. Who follows a token.** A token is followed by every account that has **received** a passage of it, through any of its holders (former holders and the giver of the new passage included).
  - Each new passage creates one `NEW_PASSAGE` row per following account, always (spec 14.12).
  - Push and email are added only when that account's `TokenSubscription` has the switch on (spec 6.8, off by default).
  - Cost if wrong: one `where` clause.
- **R2. Subscription rows are created lazily.** A `TokenSubscription` row is created on the first toggle (upsert), never at claim or attach. A missing row means both switches are off. Only an account that has received the token may toggle (`notHolder` otherwise). The current holder may toggle too (token page and thanks page). Cost: none.
- **R3. Never notify the person who made the passage.**
  - The new receiver's account is excluded.
  - For a logged-out claim, any account with a holder **on this token** that has the same `browserToken` as the new receiver is also excluded (same browser = same person, as in `isHolderOf`).
  - An account with several holders on the token gets one row, not one per holder.
  - Cost: on a shared phone, a family member's account misses one alert.
- **R4. What may leave the server.**
  - Push and email carry the token code and the passage's `locationLabel` (a city, from the place picker), and nothing else: no pseudonym, no story text. The giver-version alert is neutral (« La personne qui t'a donné le jeton… »).
  - The centre computes its text at read time:
    - for a passage that is disputed **now**, the city is dropped (« … a fait un nouveau passage. »);
    - the giver's name goes through `displayNameOf`, so a masked pseudonym shows « Pseudo masqué ».
  - Cost: copy only.
- **R5. Which events leave the site.**
  - `NEW_PASSAGE` and `GIVER_VERSION`: centre row, plus push and email by the **switches of that token**.
  - `STORY_HIDDEN` and `REPORT_RESOLVED`: centre row only. Their emails already go out unconditionally since Lot 5, and they send no push.
  - Cost: one push call to add.
- **R6. Timing.**
  - Claim and giver-version fan-out runs in `after()`, after the commit and outside the token lock. A crash between the commit and the fan-out loses those alerts (accepted).
  - Moderation rows are written inside the decision or report transaction, so they are atomic with it.
  - Cost: a rare missing notification.
- **R7. Email alerts go to verified addresses only.**
  - The « Email » control can be turned on only when `emailVerified`. Otherwise it is disabled, with « Confirme ton adresse email pour recevoir les alertes par email. » and a link to Mon compte.
  - Turning it **off** always works.
  - The fan-out also checks `emailVerified`.
  - Why: verification is not blocking (Lot 4), so someone could sign up with another person's address.
  - Cost: an unverified person gets no alert email (the centre still works).
- **R8. One-click unsubscribe.**
  - `TokenSubscription.unsubscribeKey` holds 32 random bytes in base64url. It is stored raw, unique, and set when the row is created.
  - Each alert email links to `/unsubscribe/<key>`. That page shows a confirmation button; a GET changes nothing, because mail scanners open links.
  - Cost: one extra tap, and a database leak would let someone turn alerts off (harmless).
- **R9. Push configuration.**
  - Push is configured when `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` are all set. Otherwise push controls are hidden and the fan-out skips push, with no error.
  - `PUSH_OUTBOX_DIR` writes the pushes as JSON files instead of sending them (dev and e2e).
  - Cost: none.
- **R10. Push endpoint allowlist** (the server POSTs to the endpoint, so this blocks SSRF):
  - `https:` only, with a host equal to `fcm.googleapis.com` or ending with `.push.services.mozilla.com`, `.notify.windows.com` or `.push.apple.com`;
  - any host only when `PUSH_OUTBOX_DIR` is set;
  - keys checked: `p256dh` decodes to 65 bytes starting with `0x04`, `auth` decodes to 16 bytes;
  - at most **10 devices per account**, the oldest dropped;
  - an answer 404 or 410 deletes the device.
  - Cost: a new browser push service needs one line.
- **R11. Push delivery.**
  - Payload `{ title, body, url, tag }` in the recipient's locale, with `tag` = `token-<code>` (a newer alert replaces the older one for that token).
  - TTL 24 h, urgency `normal`, 4 sends at a time.
  - Cost: constants.
- **R12. A device is its endpoint.**
  - Saving an endpoint that another account owns moves it to the current account.
  - Logging out removes this browser's subscription (shared devices).
  - The device switch on Mon compte turns push on or off for this browser. The per-token « Notification » switch is per account (every device), and turning it on also subscribes the current browser.
  - Cost: re-enable after logging in again.
- **R13. PWA.**
  - `src/app/manifest.ts`; icons drawn by `src/app/icon.tsx` (`generateImageMetadata`: 192, 512, maskable 512) and `src/app/apple-icon.tsx` (180), from the logo's three circles in `#A13923` on `#FFF8F5`. No binary file in the repo.
  - The service worker handles push only. No `pushsubscriptionchange`: a dead device is pruned on 410 and re-enabled from Mon compte.
  - Cost: offline support would come later.
- **R14. Push not available.**
  - iOS outside the home-screen app: the push control is replaced by the spec 14.1 text « Ajoute le site à ton écran d'accueil pour recevoir les notifications » (not the mockup's longer sentence).
  - Permission denied: the control is disabled, with « Les notifications sont bloquées pour ce site dans les réglages de ton navigateur. »
  - No `serviceWorker` or `PushManager`: disabled, with « Ce navigateur ne peut pas recevoir de notifications. »
  - Turning a switch **off** always works.
- **R15. Nav badge.**
  - A dot, never a number (« rien à gagner »: no counters).
  - `MainLayout` computes `hasUnread` on the server. `BottomNav` checks again with `GET /api/notifications/unread` on every path change and when the tab becomes visible, because layouts do not re-render on client navigation.
  - Cost: one small request per navigation.
- **R16. Opening a notification** is a `<form>` posting a server action. The action marks the row read and redirects to a link computed on the server:
  - `NEW_PASSAGE` and `GIVER_VERSION` → `/j/<code>`;
  - `STORY_HIDDEN` → `/j/<code>` (« Mes récits » left the account page);
  - `REPORT_RESOLVED` → stays on `/notifications` (Lot 5 R9: no page).
  - It works without JS and is never triggered by a prefetch.
- **R17. Retention.**
  - Notifications are deleted after **365 days** by the nightly purge. The centre lists the latest **50**.
  - The duration goes under « Décisions en attente » (data retention), for the owner to confirm.
- **R18. Nightly purge** (job `purge`, 04:30 Paris) deletes:
  - email tokens used more than 24 h ago, or expired;
  - expired sessions;
  - notifications older than R17.
- **R19. Scheduler hardening.**
  - A `job_runs` row with `finishedAt` null and `startedAt` older than **30 min** is stale. `runJobOnce` reclaims it on conflict and runs again.
  - A failure to write `finishedAt` is logged and keeps the row (no duplicate run). A failure to delete the row is logged.
  - Slots are checked at start: hour 0–23, minute 0–59, `dayOfMonth` 1–28.
- **R20. « Nouveau passage » badge.** `markTokenSeen` moves out of the token page render, into `markTokenSeenAction`, which a client effect fires on the token page (states actuel and ancien). Prefetches and crawlers no longer clear it. Cost: without JS, the badge stays.
- **R21. Email change.** After confirmation, the **old** address gets « L'adresse email de ton compte a changé », with the new address masked (`maskEmail`). Cost: copy.
- **R22. No digest.**
  - One email per passage per subscriber, bounded by the Lot 5 claim limits (10 per hour and 30 per day per token).
  - Cost: a busy inbox for a very active token.
- **R23. Where the token switches live:**
  - « Mes jetons » shows the pills « Notification » / « Email » on every past card. The current card has none (spec 14.6).
  - The token page shows « Suivre son voyage » to a logged-in viewer in states actuel and ancien.
  - The thanks page shows it to a logged-in viewer (spec 14.4).
  - Logged out, the existing « Crée un compte pour être prévenu des prochains passages » stays. Lot 6 makes it true.
- **R24. How the e2e proves « Terminé quand ».**
  - In the browser, `PushManager.prototype.subscribe` is stubbed with `addInitScript` (headless Chromium has no push service). The real `/sw.js` is registered and checked with `context.serviceWorkers()`.
  - On the server, the outbox transport records the payload.
  - Real delivery to a phone is a manual step after deployment (docs), like the Lot 2 print test.

## Review Focus

1. **A masked pseudonym, a hidden story or a disputed passage leaks into an alert or the centre.**
   - `JSON.stringify(plan)` must contain no pseudonym and no story text.
   - A passage disputed after the alert shows no city in the centre.
   - A masked giver shows « Pseudo masqué ».
   - → Task 3, Task 6.
2. **The claimant notifies themselves, or an account is notified twice:**
   - a logged-in claim;
   - a logged-out claim from the browser of a former holder's account;
   - an account with two holders on the token.
   - → Task 6.
3. **A hostile or broken push subscription:**
   - an `http:` or internal endpoint, or bad keys, is refused;
   - an answer 410 deletes the device;
   - a send that throws does not stop the other sends or the mails.
   - → Task 4, Task 5.
4. **Push missing:**
   - no VAPID keys;
   - an iPhone outside the home-screen app;
   - permission denied.
   - Expected: no crash, and the control is hidden or explains itself. Turning a switch off always works.
   - → Task 4, Task 8.
5. **The scheduler dies mid-run, or `finishedAt` fails:** the slot runs again after 30 min, exactly once, and never twice in a row. → Task 1.

---

### Task 1: Scheduler hardening and nightly purge

**Files:**
- Create: `src/server/purge.ts` (+ db test).
- Modify:
  - `src/server/scheduler/run.ts` (+ test), `src/server/scheduler/time.ts` (+ test), `src/server/scheduler/start.ts` (+ test), `src/server/scheduler/jobs.ts`.
  - `src/server/admin-recap.test.ts`.

**Interfaces:**
- Produces:
  - `STALE_RUN_MS = 30 * 60_000` (run.ts).
  - `runJobOnce` keeps its signature. Its new behaviour:
    1. On P2002, it runs `deleteMany({ job, runKey, finishedAt: null, startedAt: { lt: now - STALE_RUN_MS } })`. When one row is deleted, it logs `[scheduler] <name> reclaimed a stale run <runKey>` and tries the insert once more; a second P2002 gives `skipped`.
    2. When the job succeeds, it updates `finishedAt` in its own `try`. A failure there is logged (`could not mark the run finished`), and the result is still `"ran"`.
    3. When the job throws, it deletes the row. A failure of that delete is logged (`could not release the run`).
  - `assertValidSlot(slot: Slot): void` (time.ts): throws `RangeError` unless `hour` is an integer 0–23, `minute` 0–59 and `dayOfMonth` (when set) 1–28. `startScheduler` calls it for every job before any run or timer.
  - `NOTIFICATION_RETENTION_DAYS = 365`, `USED_EMAIL_TOKEN_GRACE_MS = 86_400_000`.
  - `purgeExpiredData(now: Date): Promise<{ emailTokens: number; sessions: number; notifications: number }>` deletes:
    - `emailToken` rows with `usedAt < now - grace`, or with `expiresAt < now`;
    - `session` rows with `expiresAt < now`;
    - `notification` rows with `createdAt < now - 365 d`.
  - `JOBS` gains `{ name: "purge", slot: { hour: 4, minute: 30 }, run: async (now) => { await purgeExpiredData(now); } }`.

- [ ] **Step 1: Tests**
  - `run.test.ts` (db, job `test-<salt>`):
    - with a row `finishedAt: null, startedAt: now - 31 min` → `"ran"`, `run` called once, and the row now has `finishedAt`;
    - the same with `startedAt: now - 5 min` → `"skipped"`;
    - with `db.jobRun.update` spied to reject once → `"ran"`, the row still exists, and the next call → `"skipped"`.
  - `time.test.ts`: `assertValidSlot({ hour: 8, minute: 0, dayOfMonth: 29 })`, `{ hour: 24, minute: 0 }` and `{ hour: 8, minute: 60 }` throw; `{ hour: 8, minute: 0, dayOfMonth: 28 }` passes.
  - `start.test.ts`:
    - **Timer fires:** the clock starts at `2026-12-14T06:59:00Z`. Take the callback given to the `setTimeout` spy, set the clock to `07:00:00Z` and call it. Then `runJobOnce` is called with key `"2026-12-14"` and `now` `2026-12-14T07:00:00Z`, and after it resolves a second timer is armed.
    - **Capped wake-up:** the clock starts at `2026-12-14T08:00:00Z`. Fire the first timer at `14:00:00Z`: no new `runJobOnce` call, and a timer is re-armed.
    - `startScheduler([{ …job, slot: { hour: 8, minute: 0, dayOfMonth: 31 } }])` throws.
  - `purge.test.ts` (db, own user): seeds 2 email tokens (used 2 days ago; expired), 1 used 1 h ago, 1 valid, 1 expired session and 1 valid one, plus notifications at 366 and 364 days. After the purge, only the recent-used token, the valid token, the valid session and the 364-day notification remain (filtered by the test user).
  - `admin-recap.test.ts`: with 2 admins and `sendMail` failing for the first → the second is still sent and nothing is thrown; when both fail → it throws.
- [ ] **Step 2:** RED: `npx vitest run src/server/scheduler src/server/purge.test.ts src/server/admin-recap.test.ts`.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** GREEN, plus `npm run typecheck`.
- [ ] **Step 5: Commit** `fix: harden the scheduler and add the nightly purge job`

### Task 2: Lot 4 follow-ups — old-address notice, explicit « seen », transactions, test hygiene

**Files:**
- Create: `src/components/token/mark-token-seen.tsx`, `src/app/(main)/tokens/actions.ts` (+ test).
- Modify:
  - `src/server/profile.ts` (+ test), `src/app/(main)/confirm-email/page.tsx`, `src/server/email-templates.ts`.
  - `src/app/(main)/j/[code]/page.tsx`.
  - `src/server/auth-throttle.ts`, `src/server/email-tokens.ts`, `src/server/lookup-limit.ts`: array `db.$transaction([...])` → `db.$transaction(async (tx) => { await …; await …; })` with the same statements, in order.
  - `src/server/admin-guard.test.ts` (`beforeEach(() => { h.getCurrentUser.mockReset(); })`).
  - `src/server/mailer.test.ts`: temp dir removed with `rm(dir, { recursive: true, force: true, maxRetries: 3 })`.
  - `messages/*.json`.

**Interfaces:**
- Produces:
  - `EmailKind` gains `"emailChanged"`.
  - `confirmEmailChange(rawToken, now?)` returns `{ ok: true; mails: MailMessage[] } | { ok: false; reason: "invalid" | "emailTaken" }`:
    - it reads the old `email`, `locale`, `pseudonym` and `pseudonymMasked` before the update;
    - the update and the token cleanup run in one interactive transaction;
    - `mails` is one `emailChanged` mail to the **old** address, with `values: { email: maskEmail(newEmail) }` and no link.
  - The confirm page calls `sendInBackground(result.mails)` when `ok`.
  - `markTokenSeenAction(code: string): Promise<void>` (`"use server"`):
    - it does nothing when logged out, for a non-string or unknown code, or when the user has received no passage of the token;
    - otherwise it calls `markTokenSeen(user.id, tokenId)`.
  - `MarkTokenSeen({ code }: { code: string })` (client): a `useEffect` that calls the action once per code and renders `null`. The token page renders it instead of calling `markTokenSeen` during render, under the same condition (logged in, state actuel or ancien).
- Copy (FR), `emails.emailChanged`:
  - subject « L'adresse email de ton compte a changé »;
  - intro « L'adresse email de ton compte Ricochet est maintenant {email}. »;
  - outro « Si tu n'es pas à l'origine de ce changement, réponds à cet email. »

- [ ] **Step 1: Tests**
  - `profile.test.ts` (extended): after `confirmEmailChange`, `mails` has one mail whose `to` is the old address, whose subject is « L'adresse email de ton compte a changé », and whose text holds the masked new address but not the full one. An invalid token returns no mail.
  - `tokens/actions.test.ts` (mocks `getCurrentUser`, `markTokenSeen`): it is called for a holder; it is not called when logged out, for a stranger, or for `123` passed as the code.
- [ ] **Step 2:** RED.
- [ ] **Step 3:** Implement. Then run `npm run test:e2e 2>&1 | grep -c "already executing"` before and after the transaction change, and give both numbers in the task report. When warnings remain, they come from Prisma (already documented): no further change.
- [ ] **Step 4:** GREEN: `npm test`, `npm run typecheck`, and `npx playwright test e2e/account-journey.spec.ts` (the « 1 nouveau passage » badge still clears). The action now lands after hydration. If the spec leaves the token page too early, wait in the spec for the action's POST response, not with a sleep.
- [ ] **Step 5: Commit** `fix: notify the old address on email change and mark tokens seen from an action`

### Task 3: Notification schema, store and moderation rows

**Files:**
- Create: `src/server/notifications.ts` (+ db test).
- Modify:
  - `prisma/schema.prisma` → migration `notifications`:
    - `Notification`: add `@@index([userId, createdAt])` and `@@index([createdAt])` (keep `[userId, read]`).
    - `TokenSubscription`: `unsubscribeKey String @unique @map("unsubscribe_key")`. The table is empty everywhere today, so no backfill.
    - `PushSubscription`: `@@index([userId])`.
  - `src/server/moderation.ts` (+ test), `src/server/reports.ts` (+ test). `accountSelect` and the story author's `user` select gain `id`.

**Interfaces:**
- Produces (`notifications.ts`):
  - `type NotificationTarget = "passage" | "report"`.
  - `type NewNotification = { userId: string; type: NotificationType; targetType: NotificationTarget; targetId: string }`.
    - `NEW_PASSAGE`, `GIVER_VERSION` and `STORY_HIDDEN` point to a **passage** (passages are never deleted).
    - `REPORT_RESOLVED` points to the **report**.
  - `createNotifications(client: Prisma.TransactionClient, rows: NewNotification[], now?: Date): Promise<void>`: one `createMany`, with duplicates (same `userId`, `type`, `targetId`) dropped in memory first. Pass `db` outside a transaction.
  - `type NotificationItem = { id: string; read: boolean; createdAt: Date } & (`
    - `| { kind: "newPassage"; code: string; city: string | null }` (`city` is null when the passage is disputed now)
    - `| { kind: "giverVersion"; code: string; giverName: DisplayName }`
    - `| { kind: "storyHidden"; code: string }`
    - `| { kind: "reportResolved" })`.
  - `NOTIFICATION_LIST_LIMIT = 50`.
  - `listNotifications(userId: string): Promise<NotificationItem[]>`: newest first, at most 50. The targets are loaded in 2 queries (passages with token code, giver and `disputed`; reports). A row whose target is gone is skipped.
  - `notificationHref(item: NotificationItem): string`: R16 (`"/notifications"` for `reportResolved`).
  - `hasUnreadNotifications(userId: string): Promise<boolean>`: `findFirst({ where: { userId, read: false }, select: { id: true } })`.
  - `openNotification(userId: string, id: string): Promise<string>`: marks the row read when it belongs to `userId`, and returns its href. An unknown id or someone else's row returns `"/notifications"` and changes nothing.
  - `markAllNotificationsRead(userId: string): Promise<void>`.
- Moderation rows (inside the existing transactions):
  - `decideReport`, action HIDE turning a visible story hidden → `STORY_HIDDEN` for the author's account (`story.passageId`).
  - `decideReport`, every decision → `REPORT_RESOLVED` for each reporter with `reporterUserId`, except the R8-erased user (`targetId` = report id).
  - `decideDirect` HIDE → `STORY_HIDDEN` for the author's account.
  - `fileReport` auto-hide → `STORY_HIDDEN` for the author's account.

- [ ] **Step 1: Tests**
  - `notifications.test.ts` (db):
    - token `<salt>` with passages P1 (giver none), P2 (giver holder « Max », masked) and P3 (disputed); user U has rows NEW_PASSAGE→P3, GIVER_VERSION→P2 and REPORT_RESOLVED→a deleted report id:
      - `listNotifications(U)` gives 2 items, newest first: `{ kind: "newPassage", city: null }` and `{ kind: "giverVersion", giverName: { masked: true } }`;
      - `JSON.stringify` of the result does not contain `"Max"`.
    - `createNotifications` with the same row twice → 1 row.
    - `openNotification(V, rowOfU)` → `"/notifications"`, and U's row stays unread. `openNotification(U, row)` → `/j/<code>`, and the row is read.
    - `hasUnreadNotifications` is true, then false after `markAllNotificationsRead`.
  - `moderation.test.ts` (extended):
    - HIDE on a story whose author has an account → one `STORY_HIDDEN` row with `targetId` = its passage;
    - the reporter account gets `REPORT_RESOLVED` with `targetId` = its report;
    - a reporter without an account gets nothing;
    - REJECT gives `REPORT_RESOLVED` and no `STORY_HIDDEN`.
  - `reports.test.ts` (extended): a `CONCERNS_ME` report on a story whose author has an account → one `STORY_HIDDEN` row.
- [ ] **Step 2:** RED.
- [ ] **Step 3:** `npx prisma migrate dev --name notifications`, then implement.
- [ ] **Step 4:** GREEN, plus `npm run typecheck`.
- [ ] **Step 5: Commit** `feat: add the notification store and moderation notifications`

### Task 4: Push transport and PWA shell

**Files:**
- Create:
  - `src/server/push.ts` (+ test).
  - `src/lib/push-support.ts` (+ test), `src/lib/push-client.ts` (+ test).
  - `public/sw.js`, `src/pwa/sw.test.ts`.
  - `src/app/manifest.ts`, `src/app/icon.tsx`, `src/app/apple-icon.tsx`.
- Modify:
  - `package.json` (`web-push`, `@types/web-push`).
  - `next.config.ts`:
    - `serverExternalPackages: ["web-push"]`;
    - `headers()` for `/sw.js`: `Cache-Control: no-cache` and `Content-Type: application/javascript; charset=utf-8`.
  - `src/proxy.ts`: the matcher also skips `icon/`, `apple-icon` and `manifest.webmanifest`.
  - `src/app/layout.tsx`:
    - `metadata.appleWebApp = { capable: true, title: "Ricochet", statusBarStyle: "default" }`;
    - `export const viewport = { themeColor: "#FFF8F5" }`.
  - `.env.example`: `VAPID_PUBLIC_KEY=`, `VAPID_PRIVATE_KEY=` and `VAPID_SUBJECT=` (comment: `mailto:` address or site URL; empty = no push; generate with `npx web-push generate-vapid-keys`), plus a commented `# PUSH_OUTBOX_DIR=` (dev and tests).
  - `docker-compose.yml`: pass `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (`${VAR:-}`).
  - `docs/deploiement.md`, a section « Notifications push »:
    - push needs HTTPS;
    - generate the keys once on the dev machine with `npx web-push generate-vapid-keys` and put them in the Pi's `.env` (never in git);
    - changing the keys disables every device (people turn push on again from Mon compte);
    - manual check after deployment: turn on « Notification » for a token on a phone, claim it from another phone, and the first phone rings.

**Interfaces:**
- Produces (`push.ts`):
  - `type PushPayload = { title: string; body: string; url: string; tag: string }`.
  - `type PushDevice = { id: string; endpoint: string; p256dh: string; auth: string }`.
  - `type PushConfig = { publicKey: string; privateKey: string; subject: string }`.
  - `readPushConfig(env: NodeJS.ProcessEnv): PushConfig | null`: null unless all three variables are non-empty.
  - `getPushPublicKey(): string | null` (from `process.env`).
  - `type PushTransport = { send(device: PushDevice, payload: PushPayload): Promise<"sent" | "gone"> }`.
  - `createPushTransport(env: NodeJS.ProcessEnv): PushTransport | null`:
    - null without config;
    - with `PUSH_OUTBOX_DIR`, it writes `{ endpoint, payload, createdAt }` to `<dir>/<ms>-<rand>.json` (tmp + rename, as `mailer.ts`);
    - otherwise `webpush.sendNotification({ endpoint, keys }, JSON.stringify(payload), { vapidDetails, TTL: PUSH_TTL_SECONDS, urgency: "normal", timeout: 10_000 })`. A `WebPushError` with status 404 or 410 gives `"gone"`; other errors throw.
  - `PUSH_TTL_SECONDS = 86_400`, `PUSH_CONCURRENCY = 4`.
  - `sendPushes(items: { device: PushDevice; payload: PushPayload }[], transport?: PushTransport | null): Promise<void>`:
    - it runs at most 4 sends at a time and never throws;
    - `"gone"` → `pushSubscription.deleteMany({ where: { id } })`;
    - an error is logged as `[push] send failed <endpoint host>` (never the full endpoint).
- Produces (`push-support.ts`, pure):
  - `type PushEnv = { userAgent: string; platform: string; maxTouchPoints: number; standalone: boolean; hasServiceWorker: boolean; hasPushManager: boolean; permission: NotificationPermission | null }`.
  - `type PushSupport = "ready" | "iosNeedsInstall" | "unsupported" | "denied"`.
  - `type DeviceSubscription = { endpoint: string; keys: { p256dh: string; auth: string } }` (shared by the client helpers and the server validation).
  - `detectPushSupport(env: PushEnv): PushSupport`, checked in this order:
    1. iOS (`/iPhone|iPad|iPod/` in the UA, or `platform === "MacIntel" && maxTouchPoints > 1`) and not standalone → `iosNeedsInstall`;
    2. no service worker or no PushManager → `unsupported`;
    3. permission `denied` → `denied`;
    4. otherwise `ready`.
  - `readPushEnv(): PushEnv` (browser only): `standalone` = `matchMedia("(display-mode: standalone)").matches || navigator.standalone === true`.
- Produces (`push-client.ts`, browser only):
  - `urlBase64ToUint8Array(s: string): Uint8Array`.
  - `currentPushSubscription(): Promise<DeviceSubscription | null>`: `navigator.serviceWorker.getRegistration("/")`, then `pushManager.getSubscription()`. It never registers.
  - `subscribeThisDevice(publicKey: string): Promise<DeviceSubscription | "denied" | "failed">`:
    1. `register("/sw.js", { scope: "/" })`, then `navigator.serviceWorker.ready`;
    2. `Notification.requestPermission()`;
    3. `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`;
    4. returns `subscription.toJSON()`.
  - `unsubscribeThisDevice(): Promise<string | null>`: unsubscribes and returns the endpoint, or null.
- `public/sw.js` (plain JS, no import):
  - `push`: parses `event.data.json()` and calls `self.registration.showNotification(title, { body, tag, icon: "/icon/192", data: { url } })` inside `event.waitUntil`. Without data, it shows nothing.
  - `notificationclick`: closes the notification. The URL is `data.url` only when it starts with `/` and not `//`; otherwise `/notifications`. A same-origin window client is focused and navigated; otherwise `clients.openWindow(url)`.
  - No `install` cache, no `fetch` handler.
- Manifest: `name` and `short_name` « Ricochet », `lang: "fr"`, `start_url: "/"`, `scope: "/"`, `display: "standalone"`, `background_color` and `theme_color` `#FFF8F5`, icons `/icon/192` (192, any), `/icon/512` (512, any) and `/icon/maskable` (512, maskable, logo at 60 %).

- [ ] **Step 1: Tests**
  - `push.test.ts`:
    - `readPushConfig` → null when one of the 3 variables is missing.
    - With the outbox (temp dir): `send` writes one file holding the endpoint and the payload.
    - With `web-push` mocked: status 410 → `"gone"`; status 500 → throws.
    - `sendPushes` with 10 items and a transport that counts concurrent calls → never more than 4 at once. One `"gone"` item → `deleteMany` with its id (db mocked). One throwing item → the others still sent, and the log line holds the host but not the path.
  - `push-support.test.ts`:
    - iPhone Safari, not standalone → `iosNeedsInstall`;
    - iPhone standalone with PushManager → `ready`;
    - iPad desktop UA (`MacIntel`, 5 touch points), not standalone → `iosNeedsInstall`;
    - Firefox without PushManager → `unsupported`;
    - Chrome Android with permission denied → `denied`.
  - `push-client.test.ts`: `urlBase64ToUint8Array` of a known 65-byte key gives 65 bytes starting with 4.
  - `sw.test.ts` loads `public/sw.js` with `vm.runInNewContext`, with a fake `self` that captures the listeners, `registration.showNotification` and `clients`:
    - push `{ title: "Ricochet", body: "B", url: "/j/X", tag: "token-X" }` → `showNotification("Ricochet", { body: "B", tag: "token-X", icon: "/icon/192", data: { url: "/j/X" } })`;
    - a click with no open client → `openWindow("/j/X")`;
    - a click with `url: "https://evil.test"` → `openWindow("/notifications")`.
- [ ] **Step 2:** RED.
- [ ] **Step 3:** `npm install web-push && npm install -D @types/web-push`, then implement.
- [ ] **Step 4:** GREEN. Then `npm run build && npm run start:standalone`:
  - `/manifest.webmanifest`, `/icon/192` (PNG) and `/sw.js` answer 200;
  - `/sw.js` has `Cache-Control: no-cache`;
  - the server log has no error.
- [ ] **Step 5: Commit** `feat: add the web push transport, service worker and app manifest`

### Task 5: Alert subscriptions and push devices

**Files:**
- Create:
  - `src/server/alerts.ts` (+ db test), `src/server/push-devices.ts` (+ db test).
  - `src/lib/push-subscription-input.ts` (+ test).
- Modify:
  - `src/app/(main)/tokens/actions.ts` (+ test).
  - `src/app/(main)/account/actions.ts` (+ test): `logoutAction(endpoint?: unknown)`.
  - `src/server/profile.ts` (+ test): the export gains `alerts`.

**Interfaces:**
- Consumes: `getPushPublicKey()` (Task 4), `DeviceSubscription` (Task 4, `src/lib/push-support.ts`).
- Produces:
  - `push-subscription-input.ts`:
    - `isAllowedPushEndpoint(endpoint: string, anyHost: boolean): boolean` (R10);
    - `pushSubscriptionSchema`: a zod object `{ endpoint: string (max 2048), keys: { p256dh, auth } }`, refined by R10 with `anyHost` false;
    - `parsePushSubscription(input: unknown, anyHost: boolean): DeviceSubscription | null`.
  - `alerts.ts`:
    - `type TokenAlerts = { push: boolean; email: boolean }` (client components take it with `import type`);
    - `type AlertChannel = "push" | "email"`;
    - `hasReceivedToken(userId: string, tokenId: string): Promise<boolean>`: some passage of the token has a receiver with that `userId`;
    - `getTokenAlerts(userId: string, tokenId: string): Promise<TokenAlerts>`: no row gives both false;
    - `listTokenAlerts(userId: string): Promise<Map<string, TokenAlerts>>`, keyed by token code;
    - `setTokenAlert(userId: string, code: string, channel: AlertChannel, on: boolean): Promise<{ ok: true; alerts: TokenAlerts } | { ok: false; reason: "notFound" | "notHolder" | "unverified" }>`:
      - it normalises the code;
      - `unverified` only when turning email **on**;
      - it upserts on `(userId, tokenId)` and creates `unsubscribeKey = randomBytes(32).toString("base64url")`;
    - `findUnsubscribe(key: string): Promise<{ code: string; email: boolean } | null>` (read only);
    - `stopEmailAlerts(key: string): Promise<{ ok: true; code: string } | { ok: false }>`: sets `email: false`.
  - `push-devices.ts`:
    - `MAX_PUSH_DEVICES = 10`;
    - `savePushDevice(userId: string, sub: DeviceSubscription, now?: Date): Promise<void>`: upsert by `endpoint` (sets `userId`, keys and `createdAt: now`), then deletes this user's devices beyond the 10 newest;
    - `removePushDevice(userId: string, endpoint: string): Promise<void>`: only that user's row.
  - `tokens/actions.ts` (all `"use server"`, user from `getCurrentUser()`):
    - `setTokenAlertAction(code: unknown, channel: unknown, on: unknown): Promise<{ ok: true; alerts: TokenAlerts } | { error: "invalid" | "login" | "notFound" | "notHolder" | "unverified" | "pushOff" }>`. `pushOff` when turning push on while `getPushPublicKey()` is null. On success: `revalidatePath("/tokens")`.
    - `savePushDeviceAction(input: unknown): Promise<{ ok: true } | { error: "invalid" | "login" | "pushOff" }>`. `anyHost` = `Boolean(process.env.PUSH_OUTBOX_DIR)`.
    - `removePushDeviceAction(endpoint: unknown): Promise<{ ok: true } | { error: "invalid" | "login" }>`.
  - `logoutAction(endpoint?: unknown)`: when `endpoint` is a string and a user is logged in, it calls `removePushDevice` before `endSession()`.
  - `AccountExport.alerts: { code: string; push: boolean; email: boolean }[]`.

- [ ] **Step 1: Tests**
  - `push-subscription-input.test.ts`:
    - accepted: `https://fcm.googleapis.com/fcm/send/x`, `https://updates.push.services.mozilla.com/wpush/v2/x`, `https://web.push.apple.com/x`;
    - refused: `http://fcm.googleapis.com/x`, `https://evil.test/x`, `https://fcm.googleapis.com.evil.test/x`, `https://127.0.0.1/x`;
    - with `anyHost` true, `https://push.e2e.test/x` is accepted and `http:` is still refused;
    - a 65-byte `p256dh` starting with `0x04` plus a 16-byte `auth` is accepted; 64 bytes, or a first byte `0x05`, is refused.
  - `alerts.test.ts` (db):
    - a stranger → `notHolder`;
    - a former holder: email on (verified) → row created with a 43-character key; toggling twice keeps the same key;
    - unverified: email on → `unverified`, email off → ok;
    - `stopEmailAlerts(key)` → `email: false`, and push is untouched;
    - an unknown key → `{ ok: false }`;
    - `findUnsubscribe` changes nothing.
  - `push-devices.test.ts` (db):
    - the same endpoint saved by U then by V → one row, owned by V;
    - 11 saves by U with increasing `now` → 10 rows, and the first endpoint is gone;
    - `removePushDevice(V, endpointOfU)` deletes nothing.
  - `tokens/actions.test.ts` (extended):
    - logged out → `login`;
    - push on while `getPushPublicKey` is mocked null → `pushOff`, and `setTokenAlert` is not called;
    - `channel: "sms"` → `invalid`.
  - `account/actions.test.ts`: `logoutAction("https://fcm.googleapis.com/x")` calls `removePushDevice(user.id, …)` and then `endSession`.
  - `profile.test.ts`: the export lists `{ code, push, email }` for a subscribed token.
- [ ] **Step 2:** RED.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** GREEN, plus `npm run typecheck`.
- [ ] **Step 5: Commit** `feat: add per-token alert subscriptions and push devices`

### Task 6: New-passage and giver-version fan-out

**Files:**
- Create: `src/server/notification-fanout.ts` (+ db test, + `notification-fanout.deliver.test.ts` with mocks).
- Modify:
  - `src/server/claim.ts` (+ test): `ClaimResult` ok gains `passageId: string`.
  - `src/app/(flow)/j/[code]/claim/actions.ts` (+ test).
  - `src/app/(flow)/j/[code]/version/[passageId]/actions.ts` (+ test).
  - `src/server/email-templates.ts` (+ test), `messages/*.json`.

**Interfaces:**
- Consumes:
  - `createNotifications`, `NewNotification` (Task 3);
  - `PushPayload`, `PushDevice`, `sendPushes` and `getPushPublicKey` (Task 4);
  - `TokenSubscription` rows with `unsubscribeKey` (Task 5);
  - `renderEmail`, `sendMail`.
- Produces:
  - `EmailKind` gains `"newPassage" | "giverVersion"`. `EmailVars` gains `unsubscribeLink?: string`, rendered after the outro:
    - text: `t("unsubscribe")` followed by the link;
    - HTML: a 13 px paragraph with a link labelled `t("unsubscribe")`.
  - `type FanoutPlan = { notifications: NewNotification[]; pushes: { device: PushDevice; payload: PushPayload }[]; mails: MailMessage[] }`.
  - `buildPushPayload(kind: "newPassage" | "giverVersion", locale: "fr" | "en", code: string, city?: string): Promise<PushPayload>`: `title` = `push.title`, `url` = `/j/<code>`, `tag` = `token-<code>`.
  - `planNewPassage(passageId: string): Promise<FanoutPlan>`:
    - recipients: R1 and R3, users with `deletedAt` null;
    - pushes: one per device of a recipient whose subscription has `push: true`, and only when `getPushPublicKey()` is set;
    - mails: `newPassage` to a recipient with `email: true` and `emailVerified`, with `link` = `/j/<code>`, `unsubscribeLink` = `/unsubscribe/<key>`, and `values: { code, city }`. The greeting uses the pseudonym, or none when it is masked.
  - `planGiverVersion(passageId: string): Promise<FanoutPlan>`:
    - recipient: the account of the passage's **receiver**, when it exists, is not deleted and is not the giver's account;
    - a `GIVER_VERSION` row;
    - push and email by that account's switches for the token, with `values: { code }`.
  - `deliverPlan(plan: FanoutPlan): Promise<void>`: `createNotifications(db, …)`, then `sendPushes`, then the mails one by one. Each step is in its own `try` and logged (`[notify] …`); it never throws.
  - `notifyInBackground(plan: () => Promise<FanoutPlan>): void`: `after(() => plan().then(deliverPlan).catch(log))`. Outside a request scope, it falls back to a detached promise (as `sendInBackground`).
  - `claimAction`: on `ok`, it calls `notifyInBackground(() => planNewPassage(result.passageId))` before `redirect`.
  - `addVersionAction`: on `ok`, it calls `notifyInBackground(() => planGiverVersion(passageId))`.
- Copy (FR):
  - `push.title` « Ricochet ».
  - `push.newPassage` « Ton jeton {code} vient d’arriver à {city}. »
  - `push.giverVersion` « La personne qui t’a donné le jeton {code} a ajouté sa version. »
  - `emails.newPassage`:
    - subject « Ton jeton {code} vient d’arriver à {city} »;
    - intro « Ton jeton {code} a fait un nouveau passage : il vient d’arriver à {city}. Découvre ce qui s’est passé : »
  - `emails.giverVersion`:
    - subject « Une nouvelle version de ton passage »;
    - intro « La personne qui t’a donné le jeton {code} a raconté sa version de votre passage : »
  - `emails.unsubscribe` « Ne plus recevoir d’email pour ce jeton : »

- [ ] **Step 1: Tests**
  - `notification-fanout.test.ts` (db, `getAppUrl` mocked to `https://ricochet.test`, push config set through `process.env` in `beforeEach`). Token `<salt>`:
    - Passages:
      - P1 origin, receiver of user A (verified, email on, push on, 1 device);
      - P2, receiver of user B (unverified, email on);
      - P3, receiver of user A again (second holder);
      - P4, receiver « Nina » without an account;
      - P5, the new passage in « Colmar », receiver of user X, story « TEXTE-SECRET ».
    - `planNewPassage(P5)`:
      - notifications: exactly one `NEW_PASSAGE` for A and one for B, `targetId` P5, none for X;
      - pushes: 1, to A's device, with payload `{ title: "Ricochet", body: "Ton jeton <code> vient d’arriver à Colmar.", url: "/j/<code>", tag: "token-<code>" }`;
      - mails: 1, to A, with subject « Ton jeton <code> vient d’arriver à Colmar ». Its text contains `https://ricochet.test/j/<code>` and `https://ricochet.test/unsubscribe/<A's key>`, and not `scan=1`;
      - `JSON.stringify(plan)` contains neither `"TEXTE-SECRET"` nor any holder pseudonym.
    - With A's locale `en`, the push body and subject are English.
    - Without VAPID env: `pushes` is `[]` and the notifications are unchanged.
    - A logged-out new receiver (`userId` null) whose `browserToken` equals that of A's P1 holder → no row for A.
    - `planGiverVersion(P2)`: one `GIVER_VERSION` row for B, no mail (unverified). For P4, without an account: an empty plan.
  - `notification-fanout.deliver.test.ts` (mocks): `createNotifications` rejects → `sendPushes` and `sendMail` are still called; `deliverPlan` resolves.
  - `claim.test.ts`: `result.passageId` is the id of the created passage.
  - The claim and version action tests: on success, `notifyInBackground` is called once (mocked); on failure, it is not called.
  - `email-templates.test.ts`: `unsubscribeLink` shows in text and HTML, escaped.
- [ ] **Step 2:** RED.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** GREEN, plus `npm run typecheck`.
- [ ] **Step 5: Commit** `feat: notify followers of new passages and giver versions`

### Task 7: Notification centre and nav badge

**Files:**
- Create:
  - `src/lib/notification-time.ts` (+ test).
  - `src/app/(main)/notifications/actions.ts` (+ test), `src/app/(main)/notifications/notification-list.tsx` (+ test).
  - `src/app/api/notifications/unread/route.ts` (+ test).
- Modify:
  - `src/app/(main)/notifications/page.tsx`, `src/app/(main)/layout.tsx`.
  - `src/components/layout/bottom-nav.tsx` (+ `bottom-nav.test.tsx`).
  - `messages/*.json`.

**Interfaces:**
- Consumes: `listNotifications`, `NotificationItem`, `hasUnreadNotifications`, `openNotification` and `markAllNotificationsRead` (Task 3); `nameKind` (`display-name.ts`).
- Produces:
  - `notificationWhen(createdAt: Date, now: Date, locale: "fr" | "en", justNow: string): string`, in Europe/Paris:
    1. < 60 s → `justNow`;
    2. < 60 min → `Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" })` in minutes;
    3. same Paris day → in hours;
    4. previous Paris day → `format(-1, "day")` (« hier »);
    5. otherwise `{ day: "numeric", month: "short" }`, plus `year: "numeric"` when the year differs.
  - `openNotificationAction(id: unknown): Promise<void>`: logged out → `redirect("/login?next=%2Fnotifications")`. Otherwise `redirect(await openNotification(user.id, String(id)))`, after `revalidatePath("/", "layout")`.
  - `markAllReadAction(): Promise<void>`: `markAllNotificationsRead`, then `revalidatePath("/", "layout")`.
  - `GET /api/notifications/unread` → `{ unread: boolean }` with `Cache-Control: no-store`. Logged out → `{ unread: false }`.
  - `BottomNav({ hasUnread }: { hasUnread: boolean })`:
    - it keeps the value in state, and fetches the route on every `pathname` change after the first render and on `visibilitychange` to visible;
    - when unread, the « Notifications » icon gets the mockup dot (9 px, `#A13923`, 2 px white ring) and the link gets a `sr-only` « , nouvelles notifications ».
  - `MainLayout`: `hasUnread = user ? await hasUnreadNotifications(user.id) : false`.
  - `NotificationList({ items, now }: { items: NotificationItem[]; now: Date })` (client, for the forms). It follows `Notifications.dc.html`:
    - each item is a `<form action={openNotificationAction.bind(null, id)}>` whose submit button is the card, with the icon by kind (pin, chat, eye, check from the mockup);
    - unread items: white background, weight 600, icon on `#FCF2EC` in `#A13923`, and the dot `aria-label` « Non lue »;
    - read items: transparent background, weight 400, icon on `#F6ECE7` in `#57423D`;
    - « Tout marquer lu » (a form with `markAllReadAction`) only when an item is unread.
  - Page: logged out → the `tokens` page pattern (title, sentence, « Me connecter » and « Créer un compte » with `next=/notifications`). Logged in, with no item → « Rien de nouveau pour l’instant. »
- Copy (FR), `notifications.*`:
  - `newPassage` « Ton jeton {code} vient d’arriver à {city}. »
  - `newPassageNoCity` « Ton jeton {code} a fait un nouveau passage. »
  - `giverVersion` « {name} a ajouté sa version sur ton passage. » (`name` is `token.masked` or `token.anonymous` by `nameKind`)
  - `storyHidden` « Ton récit a été masqué par la modération. »
  - `reportResolved` « Ton signalement a été traité. »
  - `readAll` « Tout marquer lu »; `unread` « Non lue »; `justNow` « à l’instant »; `empty` « Rien de nouveau pour l’instant. »
  - `loggedOut` « Connecte-toi pour suivre les nouvelles de tes jetons. »
  - `nav.unreadHint` « , nouvelles notifications »

- [ ] **Step 1: Tests**
  - `notification-time.test.ts` (fr, now `2026-12-14T15:00:00Z`):
    - 30 s before → « à l’instant »;
    - 5 min → « il y a 5 min »;
    - `13:00Z` → « il y a 2 h »;
    - `2026-12-13T20:00:00Z` → « hier »;
    - `2026-11-22T10:00:00Z` → « 22 nov. »;
    - `2025-11-22T10:00:00Z` → contains « 2025 ».
  - `notification-list.test.tsx` (with `fr.json`):
    - an unread `newPassage` with Lyon shows « Ton jeton 9P3Q-XW7A-KD4N vient d’arriver à Lyon. » and « Non lue », plus « Tout marquer lu »;
    - all read → no « Non lue » and no « Tout marquer lu »;
    - `city: null` → « … a fait un nouveau passage. »;
    - `giverName: { masked: true }` → « Pseudo masqué a ajouté sa version sur ton passage. »
  - `actions.test.ts`:
    - logged out → redirect to login;
    - `openNotificationAction("x")` redirects to what `openNotification` returns (mocked `/j/ABCD-…`).
  - `route.test.ts`: logged out → `{ unread: false }` with header `no-store`.
  - `bottom-nav.test.tsx`: `hasUnread` true → the « Notifications » link's accessible name contains « nouvelles notifications »; false → it does not.
- [ ] **Step 2:** RED.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** GREEN, plus `npm run typecheck`.
- [ ] **Step 5: Commit** `feat: add the notification centre and the nav badge`

### Task 8: Alert controls — Mes jetons, token page, thanks page, Mon compte, unsubscribe page

**Files:**
- Create:
  - `src/components/alerts/alert-controls.tsx` (+ test), `src/components/alerts/alerts-section.tsx`.
  - `src/app/(main)/account/notifications-section.tsx` (+ test), `src/app/(main)/account/logout-button.tsx`.
  - `src/app/(main)/unsubscribe/[key]/page.tsx`, `src/app/(main)/unsubscribe/[key]/actions.ts`, `src/app/(main)/unsubscribe/[key]/stop-button.tsx` (+ test).
- Modify:
  - `src/components/token/my-token-card.tsx` and `src/app/(main)/tokens/page.tsx`.
  - `src/app/(main)/j/[code]/page.tsx`, `src/app/(main)/j/[code]/thanks/page.tsx`.
  - `src/app/(main)/account/page.tsx`, `src/app/(main)/account/data-section.tsx` (uses `LogoutButton`).
  - `e2e/account-journey.spec.ts` (`cardIn`), `messages/*.json`.

**Interfaces:**
- Consumes:
  - `setTokenAlertAction`, `savePushDeviceAction`, `removePushDeviceAction`, `logoutAction`, `getTokenAlerts`, `listTokenAlerts`, `findUnsubscribe` and `stopEmailAlerts` (Task 5);
  - `detectPushSupport`, `readPushEnv`, `subscribeThisDevice`, `currentPushSubscription`, `unsubscribeThisDevice` and `getPushPublicKey` (Task 4).
- Produces:
  - `AlertControls({ code, initial, pushPublicKey, emailVerified, variant, reasons = true }: { code: string; initial: TokenAlerts; pushPublicKey: string | null; emailVerified: boolean; variant: "pills" | "switches"; reasons?: boolean })` (client):
    - `pills`: the two `MesJetons.dc.html` buttons « Notification » / « Email », with `aria-pressed`; on is `#A13923` with white text, off is `#F6ECE7` with `#57423D` text.
    - `switches`: two `Switch` rows in `#FCF2EC` boxes, « Notification sur ce téléphone » and « Email » (`Main.dc.html`).
    - Push control:
      - absent when `pushPublicKey` is null;
      - support is detected after mount;
      - turning it on runs `subscribeThisDevice`, then `savePushDeviceAction`, then `setTokenAlertAction(code, "push", true)`;
      - `"denied"` shows the R14 line;
      - turning it off calls `setTokenAlertAction(code, "push", false)` only.
    - Email: disabled when `!emailVerified && !email`, with the R7 line (when `reasons`).
    - The state is optimistic: a returned error restores it. While a call is pending, the control is disabled.
  - `AlertsSection({ code, tokenId, user })` (server): « Suivre son voyage » (h2, card per `Main.dc.html`) with `AlertControls variant="switches"`.
    - Token page: rendered when logged in and the state is actuel or ancien, after `TurnReminder`.
    - Thanks page: rendered when `identity.user !== null`.
  - Mes jetons:
    - each group is a `<section aria-labelledby>` (role region named by its h2);
    - each card root has `data-code={code}`;
    - a past card becomes a `div` holding the `Link` (unchanged content) and `AlertControls variant="pills" reasons={false}`;
    - the page shows the R7 line once at the top when the email is unverified and there is a past card.
  - `account-journey.spec.ts`: `cardIn(page, heading, code)` = `page.getByRole("region", { name: heading }).locator(`[data-code="${code}"]`)`.
  - `NotificationsSection({ pushPublicKey }: { pushPublicKey: string | null })` (`Compte.dc.html`):
    - h2 « Notifications »;
    - the row « Sur ce téléphone » with « Activer » (primary), or « Désactiver » (soft) when `currentPushSubscription()` is not null. « Désactiver » runs `unsubscribeThisDevice`, then `removePushDeviceAction`;
    - the row is replaced by the R14 line when support is not `ready`, and is absent when `pushPublicKey` is null;
    - then the link « Réglages jeton par jeton » → `/tokens`.
    - It sits between `StoriesSection` and `DataSection`.
  - `LogoutButton` (client): `const endpoint = await unsubscribeThisDevice().catch(() => null)`, then `await logoutAction(endpoint)`.
  - Unsubscribe page (`robots: { index: false }`, `referrer: "no-referrer"`):
    - `findUnsubscribe(key)`: null → « Ce lien n’est plus valable. »;
    - `email: false` → the done state;
    - otherwise the title and `StopButton`.
    - `stopEmailAlertsAction(key: unknown): Promise<{ ok: true } | { error: "invalid" }>`.
- Copy (FR):
  - `alerts.title` « Suivre son voyage »; `alerts.pushSwitch` « Notification sur ce téléphone »; `alerts.push` « Notification »; `alerts.email` « Email ».
  - `alerts.iosHelp` « Ajoute le site à ton écran d'accueil pour recevoir les notifications »
  - `alerts.denied` « Les notifications sont bloquées pour ce site dans les réglages de ton navigateur. »
  - `alerts.unsupported` « Ce navigateur ne peut pas recevoir de notifications. »
  - `alerts.unverified` « Confirme ton adresse email pour recevoir les alertes par email. »; `alerts.unverifiedLink` « Mon compte ».
  - `alerts.error` « Le réglage n’a pas pu être enregistré. Réessaie. »
  - `account.notifications.title` « Notifications »; `.device` « Sur ce téléphone »; `.enable` « Activer »; `.disable` « Désactiver »; `.perToken` « Réglages jeton par jeton ».
  - `unsubscribe.title` « Ne plus recevoir d’email pour le jeton {code} ? »; `.stop` « Arrêter les emails »; `.done` « C’est noté : plus d’email pour ce jeton. »; `.invalid` « Ce lien n’est plus valable. »; `.tokens` « Mes jetons ».

- [ ] **Step 1: Tests** (`push-client` and the actions mocked)
  - `alert-controls.test.tsx`:
    - `pushPublicKey: null` → no « Notification » button, but « Email » is there;
    - iPhone non-standalone env → the iOS help text, and no push button;
    - unverified with email off → « Email » disabled and the R7 line; with email on → enabled;
    - a click on « Notification » → `subscribeThisDevice`, `savePushDeviceAction` and `setTokenAlertAction("CODE", "push", true)` are called in order, and the button gets `aria-pressed="true"`;
    - `setTokenAlertAction` resolving `{ error: "notHolder" }` → back to `aria-pressed="false"`, with « Le réglage n’a pas pu être enregistré. Réessaie. »;
    - `subscribeThisDevice` resolving `"denied"` → the denied line, and no `setTokenAlertAction` call.
  - `notifications-section.test.tsx`:
    - `pushPublicKey: null` → no « Sur ce téléphone », but the link is there;
    - with an existing subscription → « Désactiver »; a click calls `unsubscribeThisDevice`, then `removePushDeviceAction(endpoint)`.
  - `stop-button.test.tsx`: a click calls `stopEmailAlertsAction(key)` and shows « C’est noté : plus d’email pour ce jeton. »
- [ ] **Step 2:** RED.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** GREEN: `npm test`, `npm run typecheck`, and `npx playwright test e2e/account-journey.spec.ts`.
- [ ] **Step 5: Commit** `feat: add per-token alert controls, the device switch and the unsubscribe page`

### Task 9: End-to-end notification journey, docs and progress

**Files:**
- Create: `e2e/notifications.spec.ts`, `e2e/fixtures/push.ts`.
- Modify:
  - `playwright.config.ts`:
    - `process.env.PUSH_OUTBOX_DIR = path.resolve(process.env.PUSH_OUTBOX_DIR ?? "e2e/.push-outbox")`;
    - when `VAPID_PUBLIC_KEY` is unset, set it, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT = "mailto:e2e@ricochet.test"` from `webpush.generateVAPIDKeys()`.
  - `e2e/global-setup.ts`: empty the push outbox like the mail outbox.
  - `e2e/fixtures/seed.ts`: token `E2EA-NTFC-8888` (export `NOTIF_CODE`) with no passage.
  - `.gitignore`: `e2e/.push-outbox`.
  - `docs/deploiement.md`, « Planificateur »: the 04:30 purge (email links, sessions, and notifications after 365 days).
  - `CLAUDE.md`:
    - « 6. Notifications : **code terminé**, à valider par une vraie notification sur un téléphone après le déploiement (HTTPS et clés VAPID) » and « 7. Finitions et lancement : **à démarrer** »;
    - under « Décisions en attente », add « durée de conservation des notifications (365 jours par défaut) » to the retention item.

**Interfaces:**
- Produces: `waitForPush(endpoint: string, timeoutMs = 5000): Promise<PushPayload>`, which polls `PUSH_OUTBOX_DIR` as `waitForMail` does.

- [ ] **Step 1: e2e `notifications.spec.ts`** (serial; `salt`; email `notif-<salt>@e2e.ricochet.test`; `ENDPOINT = https://push.e2e.test/<salt>`)
  1. **Camille** (390×844, permissions `geolocation` and `notifications`, Strasbourg). Her `addInitScript` sets:
     - `Notification.requestPermission = async () => "granted"`;
     - `PushManager.prototype.subscribe`, resolving a fake subscription stored on `window`, with `endpoint: ENDPOINT`, `toJSON()` returning valid keys (65 bytes starting with `0x04`, and 16 bytes, base64url) and `unsubscribe()`;
     - `PushManager.prototype.getSubscription`, returning that subscription or null.
  2. She signs up through `/login?mode=signup`, opens the link of the « Confirme ton adresse email » mail, then launches the chain on `NOTIF_CODE` (`?scan=1` → « Lancer la chaîne »).
  3. On the thanks page, in « Suivre son voyage », she turns on « Notification sur ce téléphone » and « Email »: both switches have `aria-checked="true"`. `context.serviceWorkers()` holds a worker whose URL ends with `/sw.js`.
  4. **Hugo** (a new context, logged out) claims `NOTIF_CODE` in Strasbourg.
  5. Checks:
     - `waitForPush(ENDPOINT)` → `body` is « Ton jeton E2EA-NTFC-8888 vient d’arriver à Strasbourg. » and `url` is `/j/E2EA-NTFC-8888`;
     - `waitForMail(camille, "Ton jeton E2EA-NTFC-8888 vient d’arriver à Strasbourg")` → its text has a `/unsubscribe/` link and no `scan=1`.
  6. Camille opens `/tokens`:
     - the nav link « Notifications » has the accessible name « Notifications, nouvelles notifications »;
     - in the region « Passés entre mes mains », the card `NOTIF_CODE` has « Notification » and « Email » with `aria-pressed="true"`.
  7. In `/notifications`, the item « Ton jeton E2EA-NTFC-8888 vient d’arriver à Strasbourg. » shows « Non lue ».
     - A click leads to `/j/E2EA-NTFC-8888`, with no `scan` in the URL and the heading « Ce jeton a continué sa route ».
     - Back on `/notifications`: no « Non lue », no « Tout marquer lu », and the nav link is plain « Notifications ».
  8. She opens the unsubscribe link → « Arrêter les emails » → « C’est noté : plus d’email pour ce jeton. ». In `/tokens`, the card's « Email » has `aria-pressed="false"` and « Notification » is still `true`.
  9. Hugo opens `/notifications`: he sees « Connecte-toi pour suivre les nouvelles de tes jetons. »
- [ ] **Step 2:** Everything green locally: `npm run lint && npm run typecheck && npm test && npm run test:e2e && npm run build`.
- [ ] **Step 3: Commit** `test: add end-to-end notification journey and update progress`

**Lot done when:** a former holder with an account, with push and email on, sees the new passage in the centre and gets the push payload and the email after someone else claims the token, as shown by `notifications.spec.ts`. Delivery to a real phone is checked after deployment (`docs/deploiement.md`).
