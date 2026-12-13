# Lot 4 : Comptes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** People can create an account (email + password), log in and out, confirm their email (non-blocking) and reset a forgotten password. They can create the account from the confirmation screen and attach the passages made with a pseudonym in this browser. They find all their tokens in « Mes jetons » and follow each journey. In « Mon compte » they change their pseudonym, email, password and language, edit or delete their stories (versions are kept), download their data and delete their account, choosing what happens to their stories. The admin moves from HTTP Basic to a logged-in user with role `ADMIN`.

**Architecture:**
- **Custom auth, no Auth.js.**
  - Sessions live in the database. The `ricochet_session` cookie holds a random secret; only its SHA-256 is stored.
  - Passwords are hashed with `node:crypto` scrypt, so there is no native dependency in the ARM64 image.
  - One-time email links are rows with a hashed token, a type, an expiry and a `usedAt`.
- **Two identities, one viewer.** A person is recognised through the browser key of Lot 3 (`ricochet_holder`) **or** through the logged-in account (`Holder.userId`). `getViewer`, `claimToken` and `addGiverStory` accept both. A logged-in claim still stores the browser key hash, so the browser stays recognised after logout.
- **Mailer.** nodemailer over SMTP when `SMTP_HOST` is set. Otherwise, it writes JSON files to `MAIL_OUTBOX_DIR`, which Playwright reads.
- **Mutations.** All of them are server actions: Next.js compares `Origin` with the host, and that check is our CSRF protection. The only new route handler is the read-only data export.

**Tech Stack:** Next.js 16 App Router (server actions, `cookies()`), Prisma 7 + PostgreSQL 17, `node:crypto` (scrypt, randomBytes, timingSafeEqual), nodemailer, next-intl 4 (`createTranslator` for emails), React Hook Form + Zod, Vitest, Playwright.

**Spec:** `docs/conception.md`, sections 3, 5.6, 6.1, 6.2, 6.7, 6.9, 8, 9, 11, 12, 14.0, 14.1, 14.2, 14.4, 14.6, 14.7, 14.10 and 15 (Lot 4). Mockups: `docs/maquettes/Connexion.dc.html`, `Identification.dc.html`, `Confirmation.dc.html`, `MesJetons.dc.html`, `Compte.dc.html`, `Main.dc.html` (states `actuel` and `ancien`, also shown by `Actuel.dc.html` and `Ancien.dc.html`).

## Global Constraints

- All Lot 1 to Lot 3 constraints still hold:
  - Code and commits in English. UI in French (tutoiement) and English. No hard-coded UI text, and the parity test `src/i18n/messages.test.ts` passes.
  - Mobile first at 390 px, with the palette and shapes of `src/app/globals.css`. No versioned secrets. npm only.
- Texts are copied **word for word** from the mockups wherever they exist (`Connexion`, `Identification`, `Confirmation`, `MesJetons`, `Compte`, `Main`). This plan gives the copy that no mockup has. Every new text also gets an English translation.
- Every submit button stays greyed out while its form is incomplete, with a `SubmitHint` below that names what is missing. The items are joined with `Intl.ListFormat`, as in `claim-flow.tsx`. This applies even where the mockup shows no hint.
- Input screens have **no navigation bar** and live in the `src/app/(flow)` group with a back arrow: login, forgot password, reset password, attach, change email, change password, edit a story. Result and list pages keep the bar and live in `src/app/(main)`: `/tokens`, `/account`, `/verify-email`, `/confirm-email`, `/terms`.
- Security:
  - The database never holds a password, a session token or an email-link token in clear. Passwords are stored as scrypt strings; tokens as `sha256` hex.
  - Cookies are `httpOnly`, `sameSite: "lax"`, `path: "/"`, and `secure: shouldUseSecureCookie(process.env)`.
  - Server functions take the user id from `getCurrentUser()`, never from client input.
  - Every redirect target that comes from the request (`next`) goes through `safeNext`.
  - Mutations happen only in server actions. No mutating route handler is added; if one ever is, it must reject requests whose `Origin` differs from `getAppUrl()`.
  - Login, forgot password, email change and resend never reveal whether an address has an account. The one exception is signup (see Rulings).
- Emails are sent in `User.locale`, as plain text plus simple HTML. Every interpolated value is HTML-escaped in the HTML part. Links are built from `getAppUrl()`.
- DB tests live in `src/server/**/*.test.ts` and are wrapped in `describe.skipIf(!process.env.DATABASE_URL)`. They use a random salt for emails, codes and hashes, and delete what they created in `afterAll`.
- Each schema change is its own migration, created with `npx prisma migrate dev --name <name>` against the dev database (`DATABASE_URL` in `.env`, localhost:5434). Never start, stop or modify Docker containers. CI fails if the schema and the migrations differ.
- Not in this lot:
  - Lot 6: push and email alerts (the « Notification » / « Email » buttons on Mes jetons, the switches on the confirmation and token pages, the « Notifications » section of Mon compte, the Notifications tab content).
  - Lot 5: « Signaler », the admin view of story versions and users.
  - Lot 7: the legal texts. Only a `/terms` stub is added here.

## Rulings (made before execution)

Decisions given by the controller:

- **C1. Sessions.**
  - Custom DB-backed sessions, no Auth.js. The model `Session` has `tokenHash` = sha256 hex of 32 random bytes in base64url.
  - The cookie is `ricochet_session`. It lasts 90 days, sliding, and the database expiry is refreshed at most once a day.
  - Logout deletes the row. A password change deletes the user's other sessions; a password reset deletes all of them.
  - Why: no dependency, full control, revocable. Cost if wrong: swapping the session module.
- **C2. Passwords.** Hashed with scrypt N=16384, r=8, p=1, a 16-byte salt and a 64-byte key. Stored as `scrypt$16384$8$1$<salt b64url>$<hash b64url>` and compared with `timingSafeEqual`. Length 8 to 128 characters. Why: no native module to build for ARM64, and the stored string describes its own parameters, so they can be raised later. Cost: none.
- **C3. One-time email links.** Model `EmailToken` with type `VERIFY_EMAIL | RESET_PASSWORD | CHANGE_EMAIL`, a hashed token, an expiry and `usedAt`. Validity: reset 1 h (spec), verify 7 days, change-email 24 h. Each link works once. Issuing a link invalidates the user's earlier unused links of the same type. Cost if wrong: TTL constants.
- **C4. Mailer.**
  - nodemailer, configured by `SMTP_HOST/PORT/USER/PASSWORD/FROM`.
  - Without `SMTP_HOST`, the message goes to a file sink in `MAIL_OUTBOX_DIR`. Why a file and not a dev-only route: the e2e tests run the **production** standalone build (`NODE_ENV=production`), so a route gated on `NODE_ENV` cannot serve them, while files are simple and readable by Playwright on the same machine.
  - With neither SMTP nor outbox: outside production, the message (link included) goes to `console.info`; in production, `console.warn` names the email kind but never the link.
  - Cost if wrong: one module.
- **C5. Throttling.**
  - Login is limited per (device, email) and per email. The error is always « Email ou mot de passe incorrect. », and the limit message is « Trop d'essais. Réessaie dans quelques minutes. ».
  - Storage is a DB table with a global purge, like `lookup-limit.ts`.
  - Signup decision: see R1.
- **C6. Attaching.** At signup and login, and on the confirmation screen, the app lists the Holders with `browserToken` = this browser's hash and `userId` null, and offers to attach them. Attaching sets `userId`. A logged-in claim skips the pseudonym step and creates the Holder with the user's id, the user's pseudonym and the browser key hash.
- **C7. Viewer.** `getViewer` considers the holders of the logged-in user **or** of the browser key.
- **C8. Pseudonym change.** It rewrites the pseudonym of all the user's holders (spec 14.7: « s'affiche sur tous mes passages, anciens compris »).
- **C9. Story edits.**
  - The previous text goes into `StoryVersion`, and the story shows « modifié le … » from a new `Story.editedAt` column (not `updatedAt`). Edits have no time limit.
  - Only the account that owns the author holder may edit or delete. Deleting a story deletes it, and its versions cascade.
- **C10. Account deletion.** It asks for the password again, then offers two choices:
  - « Tout effacer »: the user's stories are deleted. Their holders are anonymised (`pseudonym` null, which displays « Un détenteur anonyme », `browserToken` null, `userId` null). The user row is deleted; sessions, email tokens, subscriptions, push subscriptions, notifications and last-seen markers cascade.
  - « Les garder sans mon nom »: the same, except that the stories stay, attached to the anonymised holders.
- **C11. « X nouveaux passages ».**
  - Based on a per-user, per-token marker `TokenLastSeen`, updated when the user opens the token page.
  - The Notification/Email buttons are Lot 6.
  - The mini-map: see R9.
- **C12. Mon compte.** It has four parts:
  - Profile: pseudonym, masked email, password, and language (saved in `User.locale`).
  - My stories: edit and delete.
  - Push block: Lot 6, omitted.
  - My data: JSON export and account deletion.
- **C13. First admin.** An `admin:promote <email>` npm script, documented in `docs/deploiement.md` (see R12). `ADMIN_USER`/`ADMIN_PASSWORD` are removed everywhere.
- **C14. Bottom nav.** It is unchanged. Logged out, « Mes jetons » shows an invitation to log in and « Compte » leads to the login screen (spec 14.0). The Notifications tab stays as it is until Lot 6.
- **C15. CSRF.** Server actions rely on Next's Origin check; a mutating route handler would have to check `Origin` (see Global Constraints).

Rulings made in this plan (spec silent or in conflict):

- **R1. Signup with an already registered email says so:** « Un compte existe déjà avec cette adresse. » plus a « Me connecter » link. Why: the account works as soon as it is created (spec 14.10, non-blocking verification), so the flow for a new address and a taken one necessarily differs. A generic message would only hide what the next screen shows. Enumeration is capped at 10 « taken » answers per device per 15 min. Cost if wrong: copy plus one throttle key.
- **R2. Login limits.**
  - 10 failures per (device, email) in 15 min.
  - 30 per email in 15 min, across all devices. This number is higher so that locking someone out takes real effort.
  - A login with an unknown email still runs one scrypt against a dummy hash, so its timing matches a known email.
  - Forgot-password and resend-verification emails: at most 3 per address per hour. Past that, nothing is sent and the screen is the same.
  - Cost: constants.
- **R3. Cookie refresh in the proxy.** The proxy re-sets the `ricochet_session` cookie on every GET it sees when the value is well-formed, because pages cannot set cookies while rendering. The database expiry slides in `findSessionUser`, at most once a day. POST requests are skipped so the proxy never races the login and logout actions. Cost: none.
- **R4. When links are consumed.** `/verify-email` and `/confirm-email` consume their token when the page opens: an email scanner that opens the link only proves the mailbox, which is the very thing being checked. `/reset-password` checks the token when the page opens but consumes it only on submit. A successful reset marks the email as verified, deletes every session, and logs the person in. Cost: none.
- **R5. Account block on the confirmation screen:** Email, Mot de passe, and one checkbox « J'accepte les conditions d'utilisation. ».
  - The mockup has no checkbox, but spec 14.10 requires accepting the terms (CGU) to create an account.
  - The age box of the claim the person has just submitted counts as the age confirmation, and the pseudonym is the one they just used.
  - The passage just made is attached automatically. The browser's other passages are offered on the attach screen.
  - Cost if wrong: one checkbox.
- **R6. « Créer un compte » on the identification step** uses the same pseudonym field: it stays disabled while the pseudonym is empty, then continues to the story step. After the claim, `/j/<code>/thanks?account=1` focuses the email field of the account block (spec 14.2: « le bloc est déjà ouvert »). The block is always visible, as in the mockup, so « déjà ouvert » means focused. Cost: none.
- **R7. Logged-in claim.** There is no identification step and no « changer » link: the pseudonym is the account's, changed in Mon compte. Cost: none.
- **R8. Attaching.**
  - It is all or nothing (spec 6.2: « tous les passages »).
  - It keeps the pseudonym each passage was published with. The account's pseudonym replaces them all only when the user changes it in Mon compte (C8).
  - « Plus tard » means it is offered again at the next login and through a banner on Mes jetons.
  - Mes jetons lists account tokens only.
  - Cost: copy.
- **R9. The mini-map is an 84×84 SVG sketch**, as in `MesJetons.dc.html`: dashed path, sage start, terracotta end, no map tiles. It is not a small Leaflet map. Why: the mockup shows a sketch, and N Leaflet maps in a list would be heavy and would multiply OSM tile requests. Cost if wrong: one component.
- **R10. « X nouveaux passages »** counts the passages created after `max(last visit, the user's latest reception of that token)`. With no visit row there is no badge for passages the user has already seen as holder. Mes jetons links use `prefetch={false}`, so a prefetch never clears the badge. Cost: none.
- **R11. Admin access.**
  - A non-admin, logged-in user who opens `/admin/*` gets a 404. A logged-out visitor is redirected to `/login?next=…`.
  - The check runs in the admin layout **and** in every admin page, the PDF route and the action. A layout check alone does not protect pages that render in parallel, nor route handlers.
  - An admin account cannot delete itself from Mon compte, which keeps the last admin and the `ModerationDecision.admin` relation safe.
  - Cost: none.
- **R12. `admin:promote` is a plain Node script**, `scripts/admin-promote.mjs`, using `pg`, run by `node --env-file-if-exists=.env`. It does not use tsx: tsx is not installed, and the runner image has no dev dependencies. On the Pi, the docs give the equivalent `docker compose exec db psql … UPDATE users SET role='ADMIN' …` one-liner. Cost: none.
- **R13. Anonymous holder.** It is `Holder.pseudonym = NULL`, so the type checker finds every place a name is displayed.
  - The UI shows « Un détenteur anonyme ».
  - Sentences that embed a name get their own variant, so the French stays grammatical, e.g. « Le mot d'un détenteur anonyme, qui a donné le jeton ».
  - `User.deletedAt` stays unused (hard delete, C10).
  - Cost: copy.
- **R14. Mon compte.**
  - The email is masked (`c***@mail.fr`) as in spec 14.7, although the mockup shows it in clear.
  - The deletion choices use the mockup copy « Tout effacer » / « Les garder sans mon nom ».
  - Logged out, `/account` redirects to `/login?next=/account`.
  - Cost: copy.
- **R15. Language.** The header language switcher and Mon compte both call `setLocale`. When someone is logged in, `setLocale` also saves `User.locale`. Login sets the `NEXT_LOCALE` cookie to `User.locale`, so the account's language follows the person across devices. Cost: none.
- **R16. Hidden stories.** The author may still edit a hidden story, and it stays hidden. « Modifier mon récit » appears only for authors attached to an account, in the Actuel and Ancien states. Cost: none.
- **R17. `/terms` stub page.** A stub (title « Conditions d'utilisation » + `common.comingSoon`) keeps the terms link working until Lot 7 writes the text. Cost: none.

## Review Focus

1. **Emails typed differently.**
   - « Alice@Mail.fr » at signup, then « alice@mail.fr » at login, forgot password and email change, all reach the same account.
   - Signing up again as « ALICE@mail.fr » is refused as taken, even when two signups race.
   - → Task 3 (signup, login and forgot tests), Task 9 (email change test).
2. **A hostile `next` parameter** (`//evil.com`, `/\evil.com`, `https://evil.com`, `javascript:…`, or an encoded variant) never leaves the site; it falls back to `/tokens`. → Task 1 (`safeNext` table), Task 4 (action test).
3. **One-time links reused, expired, of the wrong type, or opened twice at once:**
   - a link is accepted exactly once;
   - a reset link at 61 min is refused;
   - a verify token is refused by the reset page;
   - two concurrent consumptions give one success.
   - → Task 2.
4. **The two identities disagree:**
   - The current holder logs in on a new browser: the token page shows « Ce jeton est entre tes mains », there is no claim CTA, and the server refuses a claim with `currentHolder`.
   - Someone logs in on a browser that holds another person's pseudonym passages: they are recognised through both, and attaching shows them the list before anything changes.
   - → Task 6, Task 4.
5. **Account deletion with related rows present, and the effect on other people's chains:**
   - The account has `TokenSubscription`, `PushSubscription`, `Notification`, `Session`, `EmailToken` and `TokenLastSeen` rows, and deletion still succeeds.
   - Other people's passages and stories stay intact, and the giver link of a passage the user gave still points to the now-anonymous holder.
   - → Task 10.

---

### Task 1: Auth core — passwords, inputs, safe redirects, sessions

**Files:**
- Create:
  - `src/server/password.ts` (+ test). It must import only `node:crypto`/`node:util`, with no `@/` aliases, because the e2e seed imports it.
  - `src/lib/auth-input.ts` (+ test), `src/lib/safe-next.ts` (+ test), `src/lib/session-cookie.ts` (+ test).
  - `src/server/sessions.ts` (+ db test), `src/server/current-user.ts`.
- Modify:
  - `prisma/schema.prisma`: add model `Session` (`id`, `userId`, `tokenHash @unique`, `createdAt`, `expiresAt`, `lastSeenAt`), with User → Session `onDelete: Cascade`, `@@index([userId])` and `@@map("sessions")`. Migration `sessions`.
  - `src/proxy.ts`: the session cookie refresh (R3).

**Interfaces:**
- Produces:
  - `hashPassword(password: string): Promise<string>`: the format of C2.
  - `verifyPassword(password: string, stored: string | null): Promise<boolean>`. With `null`, it verifies against a module-level dummy hash and returns `false`. It returns `false` for a malformed string, or when N is not a power of two in `[2^14, 2^17]`, r is not in `[1, 16]`, or p is not in `[1, 4]`. It passes `maxmem: 64 * 1024 * 1024` to scrypt.
  - `src/lib/auth-input.ts` (client-safe; messages are i18n keys under `auth.errors.*`):
    - `PASSWORD_MIN = 8`, `PASSWORD_MAX = 128`, `EMAIL_MAX = 254`.
    - `normalizeEmail(raw: string): string`: trim, then lowercase.
    - `emailSchema`: `z.string().trim().toLowerCase().max(254).pipe(z.email("auth.errors.emailInvalid"))`.
    - `passwordSchema`: `z.string().min(8, "auth.errors.passwordTooShort").max(128, "auth.errors.passwordTooLong")`.
    - `loginInputSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) })`.
    - `signupInputSchema = z.object({ pseudonym: <same rule as claimInputSchema.pseudonym>, email: emailSchema, password: passwordSchema, ageConfirmed: z.literal(true), termsAccepted: z.literal(true) })`.
    - Types `LoginInput`/`LoginData` and `SignupInput`/`SignupData` (`z.input` / `z.output`).
  - `safeNext(raw: unknown, fallback = "/tokens"): string`. It returns `raw` only when it is a string of at most 512 characters that:
    - starts with `/`;
    - does not start with `//`;
    - contains no `\` and no control character;
    - satisfies `new URL(raw, "http://x").origin === "http://x"`.
  - `src/lib/session-cookie.ts`:
    - `SESSION_COOKIE = "ricochet_session"`, `SESSION_MAX_AGE = 90 * 24 * 3600`.
    - `generateSessionToken`, `isValidSessionToken` and `hashSessionToken`: re-exports of `generateBrowserKey` / `isValidBrowserKey` / `hashBrowserKey` (same 43-character format).
    - `shouldRefreshSessionCookie(method: string, value: string | undefined): boolean`: true only for `GET` with a well-formed value.
  - `src/server/sessions.ts`:
    - `type SessionUser = { id: string; sessionId: string; email: string; pseudonym: string; role: "USER" | "ADMIN"; locale: "fr" | "en"; emailVerified: boolean }`.
    - `SESSION_TTL_MS = 90 * 86_400_000`, `SESSION_SLIDE_AFTER_MS = 86_400_000`.
    - `createSession(userId: string, now?: Date): Promise<string>`: returns the raw token; only its hash is stored.
    - `findSessionUser(rawToken: string, now?: Date): Promise<SessionUser | null>`. It returns `null` for a malformed token, an unknown hash or an expired session. When `lastSeenAt` is more than 24 h old, it sets `lastSeenAt = now` and `expiresAt = now + TTL`.
    - `deleteSession(rawToken: string): Promise<void>`.
    - `deleteUserSessions(userId: string, exceptSessionId?: string): Promise<void>`.
  - `src/server/current-user.ts` (uses `next/headers`):
    - `getCurrentUser(): Promise<SessionUser | null>`, wrapped in React `cache()`.
    - `startSession(userId: string): Promise<void>`, for server actions only. It deletes the session of the current cookie if there is one, creates a new session and sets the cookie with `maxAge: SESSION_MAX_AGE`.
    - `endSession(): Promise<void>`: deletes the row and the cookie.
  - Proxy: when `shouldRefreshSessionCookie(request.method, cookie)` is true, it re-sets the cookie with the same value and options. This composes with the existing device-cookie logic.

- [ ] **Step 1: Tests**
  - `password.test.ts`:
    - `hashPassword("correct horse")` matches `/^scrypt\$16384\$8\$1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{86}$/`.
    - Two hashes of the same password differ.
    - `verifyPassword("correct horse", h)` is `true`; `verifyPassword("correct horsE", h)` is `false`.
    - `verifyPassword("x", null)`, `verifyPassword("x", "garbage")` and `verifyPassword("x", "scrypt$1048576$8$1$AAAA$BBBB")` are all `false`.
  - `auth-input.test.ts`:
    - `normalizeEmail("  Alice@Mail.FR ")` gives `"alice@mail.fr"`.
    - The signup schema refuses: a 7-character password, a 129-character one, a 41-character pseudonym, `ageConfirmed: false`, `termsAccepted: false`, and `"not-an-email"`.
    - It accepts an 8-character password, and its output email is lowercased.
  - `safe-next.test.ts`:
    - Kept as is: `"/j/4F7K-2QXM-H8TB/claim?scan=1"` and `"/%2F%2Fevil.com"` (same-origin path).
    - `"/tokens"` for each of `"//evil.com"`, `"/\\evil.com"`, `"https://evil.com"`, `"javascript:alert(1)"`, `""`, `42` and `"/a\n"`.
    - `safeNext(undefined, "/account")` gives `"/account"`.
  - `session-cookie.test.ts`: `("GET", valid)` gives true; `("POST", valid)`, `("GET", "short")` and `("GET", undefined)` give false.
  - `sessions.test.ts` (db):
    - `createSession` → `findSessionUser` returns the user, and the stored `tokenHash` ≠ the raw token.
    - An unknown token and a malformed token give `null`.
    - At `now = expiresAt + 1 ms` the result is `null`.
    - With `lastSeenAt` 25 h old, a find moves `expiresAt` to `now + 90 days`. With `lastSeenAt` 1 h old, a find writes nothing (`lastSeenAt` unchanged).
    - `deleteUserSessions(u, keep.sessionId)` leaves only `keep`.
- [ ] **Step 2:** RED (`npx vitest run src/server/password.test.ts src/lib/auth-input.test.ts src/lib/safe-next.test.ts src/lib/session-cookie.test.ts src/server/sessions.test.ts`).
- [ ] **Step 3:** Implement, then run `npx prisma migrate dev --name sessions`.
- [ ] **Step 4:** GREEN, plus `npm run typecheck`.
- [ ] **Step 5: Commit** `feat: add password hashing, database sessions and safe redirects`

### Task 2: Mailer, email templates and one-time email links

**Files:**
- Create:
  - `src/server/mailer.ts` (+ test).
  - `src/server/email-templates.ts` (+ test).
  - `src/server/email-tokens.ts` (+ db test).
- Modify:
  - `package.json`: add the `nodemailer` dependency and the `@types/nodemailer` dev dependency.
  - `prisma/schema.prisma`: enum `EmailTokenType { VERIFY_EMAIL RESET_PASSWORD CHANGE_EMAIL }` (`@@map("email_token_type")`), and model `EmailToken` (`id`, `userId`, `type`, `tokenHash @unique`, `newEmail String?`, `expiresAt`, `usedAt DateTime?`, `createdAt`) with User → `onDelete: Cascade`, `@@index([userId, type])` and `@@map("email_tokens")`. Migration `email_tokens`.
  - `messages/fr.json`, `messages/en.json`: namespace `emails`.
  - `.env.example`: `SMTP_HOST=`, `SMTP_PORT=587`, `SMTP_USER=`, `SMTP_PASSWORD=`, `SMTP_FROM=`, and a commented `MAIL_OUTBOX_DIR=` (dev and tests only).
  - `docker-compose.yml`: pass the 5 `SMTP_*` variables with `${…:-}` defaults.
  - `.gitignore`: `/e2e/.outbox/`.

**Interfaces:**
- Produces:
  - `type MailMessage = { to: string; subject: string; text: string; html: string }`.
  - `createMailTransport(env: NodeJS.ProcessEnv): { send(m: MailMessage): Promise<void> }`:
    - When `SMTP_HOST` is set: `nodemailer.createTransport({ host, port: Number(SMTP_PORT || 587), secure: port === 465, auth: SMTP_USER ? { user, pass } : undefined, connectionTimeout: 10_000 })`, sending from `SMTP_FROM`.
    - Else, when `MAIL_OUTBOX_DIR` is set: it writes `<dir>/<Date.now()>-<8 hex>.json` containing `{ to, subject, text, html, createdAt }`. The write goes to a `.tmp` file first, then `rename`, so a reader never sees half a file. The directory is created if missing.
    - Else: `console.info` with the full text outside production; in production, `console.warn("[mail] SMTP_HOST not set, email not sent:", subject)`.
  - `sendMail(m: MailMessage): Promise<void>`: uses a transport created lazily from `process.env`. Errors are logged and re-thrown; callers decide what to do with them.
  - `type EmailKind = "verifyEmail" | "resetPassword" | "changeEmail"`.
  - `renderEmail(kind: EmailKind, locale: "fr" | "en", vars: { pseudonym: string; link: string }): Promise<{ subject: string; text: string; html: string }>`:
    - It uses `createTranslator({ locale, messages, namespace: "emails" })`, with the messages imported from `messages/<locale>.json`.
    - The HTML holds paragraphs and a terracotta `#A13923` pill link with white text. Every value goes through `escapeHtml`, which escapes `& < > " '`.
  - Exact FR copy (EN equivalent in `en.json`):
    - verifyEmail:
      - subject « Confirme ton adresse email »;
      - text « Bonjour {pseudonym}, » / « Confirme ton adresse pour recevoir plus tard les alertes de tes jetons : » / `{link}` / « Ce lien est valable 7 jours. » / « Ricochet ».
    - resetPassword:
      - subject « Ton lien pour changer de mot de passe »;
      - text « Bonjour {pseudonym}, » / « Pour choisir un nouveau mot de passe, ouvre ce lien. Il est valable 1 heure. » / `{link}` / « Si tu n'as rien demandé, ignore cet email : ton mot de passe ne change pas. » / « Ricochet ».
    - changeEmail:
      - subject « Confirme ta nouvelle adresse email »;
      - text « Bonjour {pseudonym}, » / « Pour utiliser cette adresse sur Ricochet, ouvre ce lien. Il est valable 24 heures. » / `{link}` / « Si tu n'as rien demandé, ignore cet email. » / « Ricochet ».
    - EN subjects: « Confirm your email address », « Your link to change your password », « Confirm your new email address ».
  - `EMAIL_TOKEN_TTL_MS = { VERIFY_EMAIL: 7 * 86_400_000, RESET_PASSWORD: 3_600_000, CHANGE_EMAIL: 86_400_000 }`.
  - `issueEmailToken(userId: string, type: EmailTokenType, options?: { newEmail?: string; now?: Date }): Promise<string>`: deletes the user's unused tokens of that type, creates the new one, and returns the raw token (same format as the session token).
  - `consumeEmailToken(raw: string, type: EmailTokenType, now?: Date): Promise<{ userId: string; newEmail: string | null } | null>`:
    - It is atomic: `updateMany({ where: { tokenHash, type, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } })`.
    - A count of 1 returns the row; anything else returns `null`. A malformed raw token gives `null`.
  - `isEmailTokenValid(raw: string, type: EmailTokenType, now?: Date): Promise<boolean>`: a read-only check, for the reset page.
  - `emailLink(path: "/verify-email" | "/reset-password" | "/confirm-email", raw: string): string`: returns `${getAppUrl()}${path}?token=${raw}`.

- [ ] **Step 1: Tests**
  - `mailer.test.ts` (with a temp dir):
    - With `{ MAIL_OUTBOX_DIR: tmp }`, `send` writes one `.json` whose `to`/`subject`/`text` equal the input, and no `.tmp` file is left behind.
    - `vi.mock("nodemailer")`: with `{ SMTP_HOST: "smtp.x", SMTP_PORT: "465" }`, `createTransport` is called with `secure: true`; with port `"587"`, with `secure: false`.
    - With `{ NODE_ENV: "production" }` and no SMTP or outbox, `console.warn` is called, and none of its arguments contains the link.
  - `email-templates.test.ts`:
    - The FR `resetPassword` subject equals « Ton lien pour changer de mot de passe », and its text contains the link and « Il est valable 1 heure. ».
    - The EN `verifyEmail` subject equals « Confirm your email address ».
    - With `pseudonym: "<script>x</script>"`, the html contains `&lt;script&gt;` and not `<script>`.
  - `email-tokens.test.ts` (db):
    - issue → consume returns `{ userId, newEmail: null }`, and a second consume gives `null`.
    - A RESET token consumed at +59 min is ok; another one at +61 min gives `null`.
    - A VERIFY token consumed as RESET_PASSWORD gives `null`.
    - Issuing twice makes the first token give `null`.
    - `Promise.all` of two consumes of the same token gives exactly one non-null result.
    - `newEmail` round-trips for CHANGE_EMAIL.
    - `isEmailTokenValid` does not consume.
- [ ] **Step 2:** RED.
- [ ] **Step 3:** `npm install nodemailer && npm install -D @types/nodemailer`. Implement, then run `npx prisma migrate dev --name email_tokens`.
- [ ] **Step 4:** GREEN.
- [ ] **Step 5: Commit** `feat: add mailer with outbox sink and one-time email links`

### Task 3: Accounts domain — signup, login, reset, verification, attaching

**Files:**
- Create:
  - `src/server/auth-throttle.ts` (+ db test).
  - `src/server/accounts.ts` (+ db test `src/server/accounts.test.ts`, with `vi.mock("./mailer")`).
- Modify: `prisma/schema.prisma`:
  - model `AuthEvent` (`id`, `key String`, `createdAt`), with `@@index([key, createdAt])`, `@@index([createdAt])` and `@@map("auth_events")`;
  - `Holder` gets `@@index([userId])`.
  - Migration `accounts`.

**Interfaces:**
- Consumes: Task 1 (`hashPassword`, `verifyPassword`, `normalizeEmail`, `SignupData`, `LoginData`, `deleteUserSessions`), Task 2 (`sendMail`, `renderEmail`, `issueEmailToken`, `consumeEmailToken`, `emailLink`).
- Produces:
  - `auth-throttle.ts`:
    - `type ThrottleRule = { key: string; limit: number; windowMs: number }`.
    - `AUTH_WINDOW_MS = 15 * 60_000`, `MAIL_WINDOW_MS = 3_600_000`.
    - `LOGIN_DEVICE_EMAIL_LIMIT = 10`, `LOGIN_EMAIL_LIMIT = 30`, `SIGNUP_TAKEN_DEVICE_LIMIT = 10`, `MAIL_PER_EMAIL_LIMIT = 3`.
    - `isThrottled(rules: ThrottleRule[], now?: Date): Promise<boolean>`: true when any rule has ≥ `limit` events within its window.
    - `recordAuthEvent(keys: string[], now?: Date): Promise<void>`: inserts one row per key and, in the same transaction, deletes every row older than `MAIL_WINDOW_MS`.
    - `clearAuthEvents(keys: string[]): Promise<void>`.
    - Keys:
      - `login:de:<deviceId>:<email>` and `login:e:<email>` for login;
      - `signup:taken:<deviceId>` for signup;
      - `mail:<email>` for emails.
  - `accounts.ts`:
    - `signUp(input: SignupData, ctx: { deviceId: string; locale: "fr" | "en" }, now?: Date): Promise<{ ok: true; userId: string } | { ok: false; reason: "emailTaken" | "throttled" }>`:
      - If `signup:taken:<deviceId>` is throttled, it returns `throttled`.
      - An existing email (also a P2002 race) records `signup:taken:<deviceId>` and returns `emailTaken`.
      - Otherwise it creates the user (`emailVerified: false`, `locale`) and calls `sendVerificationEmail`. A mail error is logged, and signup still succeeds.
    - `logIn(input: LoginData, ctx: { deviceId: string }, now?: Date): Promise<{ ok: true; userId: string; locale: "fr" | "en" } | { ok: false; reason: "invalid" | "throttled" }>`:
      - The throttle check comes first, and still runs `verifyPassword(…, null)` so the timing stays the same.
      - Unknown email or wrong password: it records both login keys and returns `invalid`.
      - Success: it clears `login:de:<deviceId>:<email>`.
    - `requestPasswordReset(email: string, now?: Date): Promise<void>`: when `mail:<email>` is throttled or the user is unknown, it does nothing. Otherwise it records `mail:<email>`, issues RESET_PASSWORD and sends `resetPassword` in `user.locale`. It never throws because of a mail error.
    - `resetPassword(rawToken: string, newPassword: string, now?: Date): Promise<{ ok: true; userId: string } | { ok: false }>`: consumes the token, sets the new hash and `emailVerified = true`, and calls `deleteUserSessions(userId)`.
    - `verifyEmail(rawToken: string, now?: Date): Promise<boolean>`.
    - `sendVerificationEmail(userId: string, now?: Date): Promise<void>`: no-op when the email is already verified or `mail:<email>` is throttled. Otherwise it records the key, issues VERIFY_EMAIL and sends `verifyEmail`.
    - `type AttachableHolder = { holderId: string; pseudonym: string; code: string; date: string }`, where `date` is the `YYYY-MM-DD` of the passage the holder received.
    - `listAttachableHolders(keyHash: string): Promise<AttachableHolder[]>`: holders with `browserToken = keyHash`, `userId = null` and a non-null pseudonym, newest passage first.
    - `attachBrowserHolders(userId: string, keyHash: string): Promise<number>`: an `updateMany` that sets `userId` on those holders and returns the count.

- [ ] **Step 1: Tests**
  - `auth-throttle.test.ts`:
    - 10 events then `isThrottled([{ key, limit: 10, windowMs: 15min }])` is true; with `now` 15 min + 1 ms later, it is false.
    - `recordAuthEvent` purges rows older than 1 h for every key.
    - `clearAuthEvents` resets the count.
  - `accounts.test.ts`:
    - **signUp:**
      - `" Alice@Mail.FR "` is stored as `alice@mail.fr`, the hash starts with `scrypt$`, `emailVerified` is false, the locale is `"en"` when passed, and `sendMail` is called once with `to: "alice@mail.fr"`.
      - A second signup as `"ALICE@mail.fr"` gives `emailTaken`.
      - `Promise.all` of two signups with the same new email gives one ok and one `emailTaken`.
      - After 10 `emailTaken` from one device, the next attempt gives `throttled`.
      - A `sendMail` rejection still gives ok.
    - **logIn:**
      - The right password gives ok with `locale`; `"ALICE@MAIL.FR"` gives ok.
      - A wrong password gives `invalid`; an unknown email gives `invalid`.
      - 10 failures from device A, then the right password from A, give `throttled`; the same from device B gives ok.
      - 30 failures spread over devices make device C `throttled`.
    - **requestPasswordReset:**
      - An unknown email sends no mail and does not throw.
      - A known email sends one mail whose text contains `/reset-password?token=`.
      - The 4th request within the hour sends nothing more.
    - **resetPassword:** with the token from the mail, the result is ok. The old password then gives `invalid` at login and the new one gives ok. The user's sessions count is 0, `emailVerified` is true, and reusing the token gives `{ ok: false }`.
    - **verifyEmail:** true once, then false.
    - **Attaching:**
      - Holders H1 and H2 (hash X, no user), H3 (hash X, attached to another user) and H4 (hash Y): `listAttachableHolders(X)` gives [H2, H1] by passage date desc, with their token codes.
      - `attachBrowserHolders(u, X)` gives 2, then 0 the second time.
      - H3's and H4's `userId` are unchanged.
- [ ] **Step 2–4:** RED, implement plus `npx prisma migrate dev --name accounts`, then GREEN.
- [ ] **Step 5: Commit** `feat: add signup, login, password reset, email verification and attaching`

### Task 4: Login screens, attach screen and logged-out navigation

**Files:**
- Create:
  - `src/server/post-auth.ts` (+ unit test with mocks).
  - `src/lib/auth-hint.ts` (+ test).
  - `src/app/(flow)/login/page.tsx`, `auth-tabs.tsx` (client), `actions.ts` (+ `actions.test.ts`).
  - `src/app/(flow)/login/forgot/page.tsx`, `forgot-form.tsx`, `actions.ts`.
  - `src/app/(flow)/reset-password/page.tsx`, `reset-form.tsx`, `actions.ts`.
  - `src/app/(main)/verify-email/page.tsx`.
  - `src/app/(flow)/account/attach/page.tsx`, `actions.ts`.
  - `src/app/(main)/terms/page.tsx` (stub, R17).
  - `src/app/(main)/account/actions.ts` (`logoutAction`).
  - `e2e/auth.spec.ts` and `e2e/fixtures/mail.ts`.
- Modify:
  - `src/components/flow-header.tsx`: `code` becomes optional; without it, the logo is shown as in `Connexion.dc.html`.
  - `src/app/(main)/tokens/page.tsx`: the logged-out invitation.
  - `src/app/(main)/account/page.tsx`: logged out → `redirect("/login?next=/account")`. Logged in, it temporarily shows the title and « Me déconnecter » (filled in Task 9).
  - `messages/*.json` (namespace `auth`).
  - `playwright.config.ts`: `process.env.MAIL_OUTBOX_DIR = path.resolve(process.env.MAIL_OUTBOX_DIR ?? "e2e/.outbox")` before `defineConfig`. The web server inherits it, and the path must be absolute because `start-standalone.mjs` runs the server from `.next/standalone`.
  - `e2e/global-setup.ts`: empty and recreate the outbox directory.
  - `e2e/fixtures/seed.ts`: `clean` also runs `DELETE FROM users WHERE email LIKE '%@e2e.ricochet.test'` and `DELETE FROM auth_events`.
  - `e2e/navigation.spec.ts`: « Compte » logged out now lands on `/login?next=%2Faccount` with h1 « Bon retour parmi nous ».

**Interfaces:**
- Consumes: Tasks 1 to 3.
- Produces:
  - `postAuthRedirect(next: unknown): Promise<never>`: with `n = safeNext(next)`, it redirects to `/account/attach?next=${encodeURIComponent(n)}` when this browser has attachable holders, and to `n` otherwise.
  - `loginMissing({ emailOk, passwordOk }): ("email" | "password")[]`.
  - `signupMissing({ pseudonymOk, emailOk, passwordOk, ageOk, termsOk }): ("pseudonym" | "email" | "password" | "age" | "terms")[]`.
  - `loginAction(input: LoginInput, next: string): Promise<{ error: "invalid" | "throttled" }>`. On success: `startSession`, set the `NEXT_LOCALE` cookie to the user's locale (R15), then `postAuthRedirect(next)`.
  - `signupAction(input: SignupInput, next: string): Promise<{ error: "invalid" | "emailTaken" | "throttled" }>`. It uses the current `getLocale()`, the device id from `getDeviceId() ?? "anonymous"`, then `startSession` and `postAuthRedirect(next)`.
  - `forgotAction(email: string): Promise<{ sent: true } | { error: "invalid" }>`.
  - `resetAction(token: string, password: string): Promise<{ error: "invalid" | "expired" }>`: on ok, `startSession` and `redirect("/tokens")`.
  - `attachAction(next: string): Promise<void>`: requires a user and a browser key hash, calls `attachBrowserHolders`, then redirects to `safeNext(next)`.
  - `logoutAction(): Promise<void>`: `endSession()`, then `redirect("/")`.
- Screens:
  - `/login?mode=login|signup&next=…`. When already logged in, it redirects to `safeNext(next)`.
    - Header: back arrow (to `safeNext(next, "/")`) and the logo.
    - Tab group: « Connexion » / « Créer un compte », as `aria-pressed` buttons (client state, initialised from `mode`).
    - Login: h1 « Bon retour parmi nous », fields « Email » (`autocomplete="email"`) and « Mot de passe » (`current-password`), the link « Mot de passe oublié ? » to `/login/forgot`, and the button « Me connecter ».
    - Signup: h1 « Rejoins la chaîne », fields « Pseudo », « Email », « Mot de passe » (`new-password`), the checkboxes « J'ai 15 ans ou plus, ou l'accord d'un parent. » and « J'accepte les {conditions d'utilisation}. » (link to `/terms`), and the button « Créer mon compte ».
    - Hints:
      - login: « Pour te connecter : {items}. », with the items « indique ton email » and « indique ton mot de passe »;
      - signup: « Pour créer ton compte : {items}. », with the items « choisis un pseudo », « indique ton email », « choisis un mot de passe d'au moins 8 caractères », « confirme ton âge » and « accepte les conditions d'utilisation ».
    - Errors (`role="alert"`):
      - `invalid` (login): « Email ou mot de passe incorrect. »;
      - `throttled`: « Trop d'essais. Réessaie dans quelques minutes. »;
      - `emailTaken`: « Un compte existe déjà avec cette adresse. » followed by the link « Me connecter », which switches to the login tab.
  - `/login/forgot`: h1 « Mot de passe oublié », field « Email », button « Recevoir un lien », hint « Pour recevoir un lien : indique ton email. ». Once sent, it shows the sage box « Si un compte existe pour cette adresse, tu vas recevoir un lien valable 1 heure. » and the soft button « Retour à la connexion ».
  - `/reset-password?token=`:
    - When `isEmailTokenValid` is false: h1 « Ce lien n'est plus valable. » and the link « Demander un nouveau lien » to `/login/forgot`.
    - Otherwise: h1 « Nouveau mot de passe », field « Nouveau mot de passe », button « Changer le mot de passe », hint « Pour continuer : choisis un mot de passe d'au moins 8 caractères. ».
  - `/verify-email?token=`: `verifyEmail` runs when the page opens (R4).
    - Success: h1 « Ton adresse est confirmée. ».
    - Failure: h1 « Ce lien n'est plus valable. ».
    - Then the button « Voir mes jetons » to `/tokens`.
  - `/account/attach?next=`:
    - Logged out → `/login`. No browser holder → redirect to `safeNext(next)`.
    - h1 « Retrouve tes passages », then the paragraph « Ce navigateur a gardé des passages faits avec un pseudo. Rattache-les à ton compte pour retrouver ces jetons. ».
    - The list « {code} · {pseudonym} · {date} ».
    - The primary button « Rattacher à mon compte » (form → `attachAction`) and the soft link « Plus tard » to `safeNext(next)`.
  - `/tokens` logged out: h1 « Mes jetons », the text « Connecte-toi pour retrouver les jetons passés entre tes mains. », and the pill buttons « Me connecter » (`/login?next=/tokens`) and « Créer un compte » (`/login?mode=signup&next=/tokens`).
  - `/terms`: h1 « Conditions d'utilisation » and `common.comingSoon`.

- [ ] **Step 1: Tests**
  - `auth-hint.test.ts`: every combination gives the missing keys in the order shown above.
  - `post-auth.test.ts` (mocks `accounts`, `holder-session` and `next/navigation`):
    - Attachable holders with next `"/j/4F7K-2QXM-H8TB/claim?scan=1"` give `REDIRECT /account/attach?next=%2Fj%2F4F7K-2QXM-H8TB%2Fclaim%3Fscan%3D1`.
    - No holders with next `"//evil.com"` gives `REDIRECT /tokens`.
    - No browser cookie gives `REDIRECT <next>`.
  - `login/actions.test.ts`:
    - `invalid` returns `{ error: "invalid" }`, and `startSession` is not called.
    - On ok, `startSession("u1")` is called, then the action redirects.
    - Signup `emailTaken` returns `{ error: "emailTaken" }`.
    - A non-object input gives `invalid`.
  - `e2e/fixtures/mail.ts`:
    - `waitForMail(to: string, subject: string, timeoutMs = 5000): Promise<{ text: string }>` polls `MAIL_OUTBOX_DIR`.
    - `linkIn(text: string, path: string): string` returns the first URL containing `path`, rewritten to its pathname + search.
  - `e2e/auth.spec.ts`, with email `auth-<random>@e2e.ricochet.test`:
    1. `/login?mode=signup`: the button is disabled with the hint; fill in everything and submit → `/tokens`, with h1 « Mes jetons » and no invitation text.
    2. A mail « Confirme ton adresse email » arrives. Its link shows « Ton adresse est confirmée. ». Opening it again shows « Ce lien n'est plus valable. ».
    3. `/account` → « Me déconnecter » → `/`. `/account` then redirects to `/login`.
    4. A wrong password shows « Email ou mot de passe incorrect. »; the right one, with the email in capitals, leads to `/tokens`.
    5. Forgot: log out, then `/login/forgot` shows the sent message. The mail « Ton lien pour changer de mot de passe » arrives; its link → new password → `/tokens`. The old password is then refused.
    6. The forgot screen for `nobody-<random>@e2e.ricochet.test` shows the same sent message, and no mail is written for that address.
    7. `/login?next=//evil.com`: after login, the URL is `/tokens`.
- [ ] **Step 2–4:** RED, implement, GREEN (`npm test && npm run test:e2e -- auth navigation`).
- [ ] **Step 5: Commit** `feat: add login, signup, forgot password and attach screens`

### Task 5: Admin by role

**Files:**
- Create:
  - `src/server/admin-guard.ts` (+ unit test with mocks).
  - `scripts/admin-promote.mjs`.
- Modify:
  - `src/proxy.ts`: remove HTTP Basic.
  - `src/app/admin/layout.tsx` (async, guarded), `src/app/admin/page.tsx`, `src/app/admin/tokens/page.tsx` and `src/app/admin/tokens/actions.ts`.
  - `src/app/admin/batches/[id]/pdf/route.ts` (+ unit test `route.test.ts`).
  - `src/app/admin/tokens/batch-form.tsx` and `src/lib/batch-input.ts`: remove `as never`.
  - The admin batch card: the name gets `[overflow-wrap:anywhere]`.
  - `package.json`: `"admin:promote": "node --env-file-if-exists=.env scripts/admin-promote.mjs"`.
  - `.env.example`, `docker-compose.yml`, `.github/workflows/ci.yml`: remove `ADMIN_USER`/`ADMIN_PASSWORD`.
  - `docs/deploiement.md`: remove the ADMIN variables, rewrite « Espace admin », and add the SMTP variables from Task 2.
  - `e2e/fixtures/seed.ts`: admin and plain users.
  - `e2e/admin.spec.ts`.
- Delete: `src/lib/admin-auth.ts` and `src/lib/admin-auth.test.ts`.

**Interfaces:**
- Consumes: `getCurrentUser`, `SessionUser` (Task 1), the login screen (Task 4), `hashPassword` (Task 1, imported by the seed with a relative path).
- Produces:
  - `isAdminUser(user: SessionUser | null): boolean`.
  - `requireAdminPage(next: string): Promise<SessionUser>`: logged out → `redirect(\`/login?next=${encodeURIComponent(next)}\`)`; not an admin → `notFound()`.
  - The PDF route and `createBatchAction` call `isAdminUser(await getCurrentUser())`. Refused gives 404 for the route and `{ ok: false }` for the action.
  - `type BatchErrorKey = "admin.batch.nameRequired" | "admin.batch.nameTooLong" | "admin.batch.quantityRange"` and `isBatchErrorKey(v: string): v is BatchErrorKey`, both in `batch-input.ts`. The form calls `t(key)` only after the guard.
  - `scripts/admin-promote.mjs <email>`:
    - It normalises the email (trim and lowercase) and runs `UPDATE users SET role = 'ADMIN' WHERE email = $1 RETURNING id` through `pg.Client(DATABASE_URL)`.
    - It prints « <email> is now admin. » (exit 0), or « No account with this email. » (exit 1) when nothing was updated. Without an argument, it prints usage (exit 2).
  - Docs:
    - Create the account on the site, then run `npm run admin:promote -- toi@exemple.fr` from a machine that can reach the database.
    - On the Pi: `docker compose exec db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "UPDATE users SET role='ADMIN' WHERE email='toi@exemple.fr';"`.
  - Seed users (test-only credentials, not secrets):
    - `admin@e2e.ricochet.test` / `e2e-admin-password`, role ADMIN;
    - `user@e2e.ricochet.test` / `e2e-user-password`, role USER.
    - Both are pseudonym « E2E », locale fr, inserted with `hashPassword`.

- [ ] **Step 1: Tests**
  - `admin-guard.test.ts` (mocks `current-user` and `next/navigation`):
    - Logged out → `REDIRECT /login?next=%2Fadmin%2Ftokens`.
    - USER → `NOT_FOUND`.
    - ADMIN → returns the user.
  - `route.test.ts`: no user → 404; USER → 404; ADMIN with an unknown batch id → 404 (the db is mocked).
  - `e2e/admin.spec.ts`:
    - Logged out, `/admin/tokens` → URL `/login?next=%2Fadmin%2Ftokens`.
    - Logged in as `user@…`, `/admin/tokens` → response status 404.
    - Logged out, `GET /admin/batches/x/pdf` → 404.
    - Logged in as `admin@…`: create a batch and download its PDF (the existing assertions).
- [ ] **Step 2–4:** RED, implement, GREEN. Then `npm run admin:promote -- nobody@example.com` exits 1 with « No account with this email. ».
- [ ] **Step 5: Commit** `feat: protect the admin with the ADMIN role and add admin:promote`

### Task 6: Account-aware identity, claim and confirmation

**Files:**
- Create:
  - `src/server/viewer-identity.ts`.
  - `src/app/(main)/j/[code]/thanks/account-block.tsx` (client) and `src/app/(main)/j/[code]/thanks/actions.ts` (+ test).
- Modify:
  - `src/server/viewer.ts` (+ test), `src/server/claim.ts` (+ test), `src/server/accounts.ts` (+ test).
  - The claim page, `claim-flow.tsx` and `actions.ts` (+ test).
  - The version page and its action.
  - The thanks page.
  - `src/app/(main)/j/[code]/page.tsx`, `src/components/token/history.tsx`.
  - `src/lib/auth-input.ts` (`thanksSignupInputSchema`), `messages/*.json`.

**Interfaces:**
- Consumes: `getCurrentUser` (Task 1), `signUp`, `attachBrowserHolders` (Task 3), `startSession` (Task 1), `postAuthRedirect` (Task 4).
- Produces:
  - `type ViewerIdentity = { keyHash: string | null; user: { id: string; pseudonym: string } | null }`.
  - `getViewerIdentity(): Promise<ViewerIdentity>`: combines `getBrowserKeyHash()` and `getCurrentUser()`.
  - `getViewer(tokenId: string, identity: ViewerIdentity): Promise<Viewer>`.
    - A holder is « mine » when `(keyHash && holder.browserToken === keyHash) || (user && holder.userId === user.id)`.
    - `Viewer` gains `receivedPassageIds: string[]`, the passages whose receiver is mine.
    - `knownPseudonym` is `user.pseudonym` when logged in; otherwise the browser's latest holder whose pseudonym is not null.
    - With both `keyHash` and `user` null, it returns the empty viewer.
  - `claimToken(code: string, input: ClaimInput, identity: { keyHash: string; userId: string | null }, locale, now?)`.
    - `currentHolder` also when `last.receiver.userId === identity.userId` (non-null).
    - With `userId`: inside the transaction it reads the user's pseudonym and creates the holder with `{ pseudonym: user.pseudonym, userId, browserToken: keyHash }`; `input.pseudonym` is ignored.
  - `addGiverStory(passageId: string, text: string, identity: ViewerIdentity, locale)`: the giver matches by browser key or by user id. The version action no longer returns `notGiver` when the browser key is missing but a user is logged in.
  - `findBrowserCurrentHolder(tokenId: string, keyHash: string): Promise<{ id: string; pseudonym: string } | null>` (in `accounts.ts`): the latest passage's receiver when its `browserToken === keyHash`, its `userId` is null and its pseudonym is not null.
  - `attachHolder(userId: string, holderId: string, keyHash: string): Promise<boolean>` (in `accounts.ts`): an `updateMany` where `id`, `browserToken = keyHash` and `userId: null`.
  - `thanksSignupInputSchema = z.object({ email: emailSchema, password: passwordSchema, termsAccepted: z.literal(true) })`.
  - `thanksSignupAction(code: string, input): Promise<{ error: "invalid" | "notHolder" | "emailTaken" | "throttled" }>`:
    1. It resolves the token and requires no user plus `findBrowserCurrentHolder`; otherwise `notHolder`.
    2. It calls `signUp({ pseudonym: holder.pseudonym, email, password, ageConfirmed: true, termsAccepted }, …)` (R5).
    3. Then `startSession`, `attachHolder`, and `postAuthRedirect("/tokens")`.
  - `claimAction(code, input, options?: { wantsAccount?: boolean })`: on success it redirects to `/j/<code>/thanks?account=1` when `wantsAccount` is set and no one is logged in, and to `/j/<code>/thanks` otherwise.
  - `<ClaimFlow … accountPseudonym: string | null />`: when set, the flow starts at step 2, publishes as that pseudonym with no « changer » button, and the back arrow goes to `/j/<code>?scan=1`.
- Copy and UI:
  - Identification step (`Identification.dc.html`): under the pseudonym card come the separator « ou », then two soft pill buttons.
    - « Me connecter » links to `/login?next=<encodeURIComponent("/j/<code>/claim?scan=1")>`.
    - « Créer un compte » is a button, disabled while the pseudonym is empty, that sets `wantsAccount` and goes to step 2 (R6).
  - Thanks page, when no one is logged in: `AccountBlock` (`Confirmation.dc.html`).
    - h2 « Suis son voyage », then « Avec un compte, tu retrouves ce jeton et tu es prévenu de ses prochains passages. ».
    - Fields « Email » (placeholder « ton@email.fr ») and « Mot de passe ».
    - The checkbox « J'accepte les conditions d'utilisation. », with a link to `/terms`.
    - The button « Créer mon compte », with the hint « Pour créer ton compte : … » (items email / password / terms, the same keys as `signupMissing`).
    - The link « Plus tard » to `/j/<code>`.
    - The errors from Task 4, plus `notHolder`: « Ce jeton n'est plus entre tes mains. ».
    - With `?account=1`, the email field gets focus and `scrollIntoView`.
    - When someone is logged in, there is no block: the switches come in Lot 6.
  - Token page (`Main.dc.html` states actuel and ancien):
    - On passages in `viewer.receivedPassageIds`, the pill « Toi » sits next to the name.
    - In Actuel and Ancien, when no one is logged in, a soft box links « Crée un compte pour être prévenu des prochains passages » to `/login?mode=signup&next=/j/<code>`. It goes under the À ton tour block in Actuel, and under the header in Ancien.
  - Every caller of `getViewer` (token, claim, thanks and version pages) uses `getViewerIdentity()`.

- [ ] **Step 1: Tests**
  - `viewer.test.ts` (extended):
    - The user U owns holder C (current) with `browserToken: null`: `{ keyHash: null, user: U }` gives `isCurrentHolder` true.
    - A browser hash of A (former holder, unattached) plus user U gives current true (union).
    - `knownPseudonym` is U's pseudonym when logged in.
    - `receivedPassageIds` lists only the passages received by my holders.
  - `claim.test.ts` (extended):
    - A logged-in claim with input pseudonym « Ignored » creates a holder with U's pseudonym, `userId = U` and `browserToken = keyHash`.
    - When U is the current holder through a holder with another browser token, a claim with a fresh key hash and `userId = U` gives `currentHolder` and writes nothing.
    - `addGiverStory` with `{ keyHash: null, user: giverUser }` gives ok.
  - `accounts.test.ts` (extended):
    - `findBrowserCurrentHolder` returns the current holder for its hash; null for another hash; null once attached.
    - `attachHolder` with the wrong hash gives false.
  - `claim/actions.test.ts` (extended): `wantsAccount` without a user gives `REDIRECT /j/4F7K-2QXM-H8TB/thanks?account=1`; with a user, `/thanks`.
  - `thanks/actions.test.ts`:
    - With a logged-in user: `notHolder`, and `signUp` is not called.
    - With a holder: `signUp` is called with that holder's pseudonym and `ageConfirmed: true`, then `attachHolder` and the redirect.
- [ ] **Step 2–4:** RED, implement, GREEN (existing e2e included).
- [ ] **Step 5: Commit** `feat: recognise holders through their account and offer accounts in the claim flow`

### Task 7: Editing and deleting stories

**Files:**
- Create:
  - `src/server/stories.ts` (+ db test).
  - `src/app/(flow)/account/stories/[id]/page.tsx`, `story-edit-form.tsx` and `actions.ts`.
- Modify:
  - `prisma/schema.prisma`: `Story.editedAt DateTime? @map("edited_at")`. Migration `story_edited_at`.
  - `src/lib/token-view-types.ts` and `src/server/token-view.ts` (+ test).
  - `src/server/viewer.ts` (+ test), `src/components/token/history.tsx`, `src/app/(main)/j/[code]/page.tsx`, `messages/*.json`.

**Interfaces:**
- Consumes: `getCurrentUser`, `safeNext` (Task 1), `getViewer`/`ViewerIdentity` (Task 6), `storyTextSchema`.
- Produces:
  - `editStory(storyId: string, userId: string, text: string, now?: Date): Promise<{ ok: true; code: string } | { ok: false; reason: "notFound" | "notAuthor" }>`.
    - It runs in one transaction. When the trimmed text differs, it creates `StoryVersion { storyId, text: <previous text>, photoUrls: [] }` and updates `text` and `editedAt = now`.
    - When the text is unchanged, it writes nothing and returns ok.
    - `hidden` is never touched (R16).
  - `deleteStory(storyId: string, userId: string): Promise<{ ok: true } | { ok: false; reason: "notFound" | "notAuthor" }>`.
  - `getEditableStory(storyId: string, userId: string): Promise<{ id: string; text: string; code: string; date: string; locationLabel: string } | null>`.
  - `type MyStory = { id: string; code: string; date: string; locationLabel: string; role: "ORIGIN" | "RECEIVER" | "GIVER"; text: string; hidden: boolean; editedAt: Date | null }`.
  - `listMyStories(userId: string): Promise<MyStory[]>`: ordered by passage date desc, then createdAt desc.
  - Authorship rule: `story.author.userId === userId`.
  - `StoryView` visible variant gains `id: string` and `editedAt: string | null` (`YYYY-MM-DD` in Europe/Paris).
  - `Viewer` gains `editableStoryIds: string[]` (stories whose author holder has `userId = identity.user.id`; empty when logged out).
  - `History` props gain `editableStoryIds?: string[]`. The token page passes it only in the `actuel` and `ancien` states.
  - Edit actions:
    - `editStoryAction(storyId: string, text: string, next: string): Promise<{ error: "invalid" | "notFound" | "notAuthor" }>`: on ok, `redirect(safeNext(next, "/j/<code>"))`.
    - `deleteStoryAction(storyId: string): Promise<{ ok: boolean }>`: revalidates `/account`.
- Copy and UI:
  - Under a story with `editedAt`: « modifié le {date} » (12 px, ink-muted, `day: "numeric", month: "short"`). EN « edited on {date} ».
  - For an editable story: the soft pill « Modifier mon récit » links to `/account/stories/<id>?next=/j/<code>`. It sits under the receiver or origin story; for the giver story, it sits in the giver box.
  - Edit page:
    - Logged out → `/login?next=…`. Not the author → `notFound()`.
    - Back arrow to `safeNext(next, "/account")`.
    - h1 « Modifier mon récit », the meta line « {date} · {lieu} · {code} », the textarea with the `n / 1000` counter, and the button « Enregistrer ».
    - Hint « Pour enregistrer : écris au moins 3 caractères. ».

- [ ] **Step 1: Tests**
  - `stories.test.ts`:
    - A first edit by the author gives ok; there is 1 version holding the old text, the new text is saved and `editedAt` = now.
    - A second edit makes 2 versions, oldest first by `createdAt`.
    - Editing with the same text plus spaces creates no version and leaves `editedAt` unchanged.
    - Another user gives `notAuthor`, and the text is unchanged.
    - An unknown id gives `notFound`.
    - Editing a hidden story keeps `hidden: true`.
    - `deleteStory` by the author removes the story and its versions (count 0). Another user gives `notAuthor`.
    - `listMyStories` returns only U's stories, with their codes, newest first.
  - `token-view.test.ts` (extended): a visible story exposes its `id` and `editedAt: "2026-12-14"` after an edit at `2026-12-14T10:00:00Z`.
  - `viewer.test.ts` (extended): `editableStoryIds` holds U's attached stories only. With the same browser hash but logged out, it is empty.
- [ ] **Step 2–4:** RED, implement plus `npx prisma migrate dev --name story_edited_at`, then GREEN.
- [ ] **Step 5: Commit** `feat: let authors edit and delete their stories with kept versions`

### Task 8: Mes jetons

**Files:**
- Create:
  - `src/server/my-tokens.ts` (+ db test).
  - `src/lib/mini-journey.ts` (+ test), `src/components/token/mini-journey.tsx`, `src/components/token/my-token-card.tsx`.
- Modify:
  - `prisma/schema.prisma`: model `TokenLastSeen` (`id`, `userId`, `tokenId`, `seenAt`), with `@@unique([userId, tokenId])`, User → Cascade, Token → Cascade, and `@@map("token_last_seen")`. Migration `token_last_seen`.
  - `src/app/(main)/tokens/page.tsx`, `src/app/(main)/j/[code]/page.tsx` and `messages/*.json`.

**Interfaces:**
- Consumes: `getCurrentUser`, `getViewerIdentity`, `listAttachableHolders`, `todayInParis`.
- Produces:
  - `type MyTokenCard = { code: string; points: { lat: number; lng: number }[]; passages: number; cities: number; currentCity: string; heldSinceDays: number; newPassages: number }`:
    - `points` are chronological;
    - `heldSinceDays` is set for current tokens only, `newPassages` for past tokens only; both are 0 otherwise.
  - `listMyTokens(userId: string, now?: Date): Promise<{ current: MyTokenCard[]; past: MyTokenCard[] }>`:
    - A token is listed when one of the user's holders received a passage on it.
    - « current » when the latest passage (date desc, createdAt desc) has a receiver with `userId = userId`; « past » otherwise.
    - Current tokens are sorted by reception date desc, past tokens by the latest passage's `createdAt` desc.
    - `heldSinceDays` = whole days from the latest passage's date to `todayInParis(now)`.
    - `newPassages` = the count of passages with `createdAt > max(seenAt, the user's latest received createdAt on that token)` (R10).
    - `cities` = distinct `locationLabel`s; `passages` counts all passages, origin included.
  - `markTokenSeen(userId: string, tokenId: string, now?: Date): Promise<void>`: an upsert. The token page calls it when a user is logged in and the state is `actuel` or `ancien`.
  - `miniJourney(points: { lat: number; lng: number }[], size = 84, pad = 14): { d: string; start: { x: number; y: number }; end: { x: number; y: number } } | null`:
    - `null` when empty.
    - The projection is equirectangular, with x = lng × cos(mean lat), and north up.
    - The bounding box is scaled uniformly into `[pad, size - pad]` and centered.
    - A single point (or identical points) gives `start = end = { x: 42, y: 42 }` and `d = ""`.
    - Values are rounded to 1 decimal.
  - `<MiniJourney points={…} />`: an 84×84 SVG with `aria-hidden`, rounded 18 px, background `#F0E6E1`. The path is dashed `#A13923`, width 2, `stroke-dasharray="3 4"`. Start: sage circle r=5; end: terracotta circle r=5, both with a white stroke.
- Copy and UI (`MesJetons.dc.html`; links use `prefetch={false}`):
  - h1 « Mes jetons ». h2 « En ce moment » and « Passés entre mes mains », uppercase via CSS with `tracking-[0.08em]`. A group with no token is not rendered.
  - Current card: border `1.5px #E7B9AC`, linking to `/j/<code>`.
    - The code, then `{days, plural, =0 {Chez toi depuis aujourd'hui} one {Chez toi depuis # jour} other {Chez toi depuis # jours}}`.
    - Then `{passages, plural, one {# passage} other {# passages}} · {cities, plural, one {# ville} other {# villes}}`.
  - Past card:
    - The code, then « Maintenant à {city} », then the stats line.
    - When `newPassages > 0`, the pill `{count, plural, one {# nouveau passage} other {# nouveaux passages}}` with the terracotta dot.
    - No alert buttons (Lot 6).
  - With no token at all: « Aucun jeton pour l'instant. Scanne un jeton reçu pour le retrouver ici. ».
  - When this browser has attachable holders, a soft banner at the top says `{count, plural, one {Ce navigateur garde un passage fait avec un pseudo.} other {Ce navigateur garde # passages faits avec un pseudo.}}`, with the link « Les rattacher » to `/account/attach?next=/tokens`.

- [ ] **Step 1: Tests**
  - `mini-journey.test.ts`:
    - `[]` gives null.
    - One point gives start = end = (42, 42).
    - Strasbourg (48.57, 7.75) then Mulhouse (47.75, 7.34): `start.y < end.y` (north up) and all coordinates lie within [14, 70].
    - Two points on the same latitude give equal `y` values at 42.
  - `my-tokens.test.ts`:
    - On token T1, U received the latest passage dated 2026-12-11; with `now = 2026-12-14T12:00Z`, T1 is in `current` with `heldSinceDays: 3`.
    - On token T2, U received passage 2, then two other people received passages 3 and 4: T2 is in `past` with `newPassages: 2`, `currentCity` = the label of passage 4, and `passages: 4`.
    - After `markTokenSeen(U, T2)`, `newPassages` is 0; one more passage makes it 1.
    - On token T3, U received twice (a loop) and is current: T3 appears only in `current`.
    - Another user's tokens never appear.
- [ ] **Step 2–4:** RED, implement plus `npx prisma migrate dev --name token_last_seen`, then GREEN.
- [ ] **Step 5: Commit** `feat: add Mes jetons with mini journeys and new-passage badges`

### Task 9: Mon compte — profile, stories, export

**Files:**
- Create:
  - `src/server/profile.ts` (+ db test).
  - `src/lib/mask-email.ts` (+ test).
  - `src/app/(main)/account/` components: `profile-section.tsx`, `stories-section.tsx`, `data-section.tsx`.
  - `src/app/(flow)/account/email/page.tsx`, `email-form.tsx`, `actions.ts`.
  - `src/app/(flow)/account/password/page.tsx`, `password-form.tsx`, `actions.ts`.
  - `src/app/(main)/confirm-email/page.tsx`.
  - `src/app/api/account/export/route.ts` (+ unit test).
- Modify:
  - `src/app/(main)/account/page.tsx` and `actions.ts`.
  - `src/i18n/actions.ts` (+ test).
  - `src/components/layout/language-switcher.tsx` (`variant?: "compact" | "full"`).
  - `src/lib/auth-input.ts` (`changeEmailSchema`, `changePasswordSchema`) and `messages/*.json`.

**Interfaces:**
- Consumes: Tasks 1–3 and 7 (`listMyStories`, `deleteStoryAction`).
- Produces:
  - `maskEmail(email: string): string`: the first character + `***@` + the domain.
  - `updatePseudonym(userId: string, pseudonym: string): Promise<void>`: in one transaction, it updates `user.pseudonym` and every holder with that `userId` (C8).
  - `requestEmailChange(userId: string, newEmail: string, currentPassword: string, now?: Date): Promise<{ ok: true } | { ok: false; reason: "wrongPassword" | "sameEmail" }>`:
    - A wrong password records `login:e:<email>`.
    - When the new address is free, it issues CHANGE_EMAIL with `newEmail` and sends `changeEmail` **to the new address** in `user.locale`.
    - When the new address belongs to another account, it returns ok and sends nothing, so it never reveals the address.
    - It is throttled by `mail:<newEmail>`.
  - `confirmEmailChange(rawToken: string, now?: Date): Promise<{ ok: true } | { ok: false; reason: "invalid" | "emailTaken" }>`: sets `email = newEmail` and `emailVerified = true`. A P2002 conflict gives `emailTaken`.
  - `changePassword(userId: string, sessionId: string, currentPassword: string, newPassword: string): Promise<{ ok: true } | { ok: false; reason: "wrongPassword" }>`: on ok, it calls `deleteUserSessions(userId, sessionId)`.
  - `setUserLocale(userId: string, locale: "fr" | "en"): Promise<void>`. `setLocale` also calls it when `getCurrentUser()` is not null (R15).
  - `type AccountExport = { exportedAt: string; profile: { email; pseudonym; locale; emailVerified; createdAt }; passages: { token: string; role: "receiver" | "giver"; type; date; locationLabel; locationPrecision; lat; lng; tokenOfTheMonthConsent }[]; stories: { token: string; role; text; language; hidden; createdAt; editedAt: string | null; versions: { text: string; createdAt: string }[] }[] }`.
  - `buildAccountExport(userId: string, now?: Date): Promise<AccountExport>`.
  - `GET /api/account/export`:
    - Logged out → 401.
    - Otherwise 200 with `Content-Type: application/json; charset=utf-8`, `Content-Disposition: attachment; filename="ricochet-mes-donnees-<YYYY-MM-DD>.json"` and `Cache-Control: no-store`.
  - Actions:
    - `updatePseudonymAction(pseudonym)` and `resendVerificationAction()` (calls `sendVerificationEmail`, then returns `{ sent: true }`), both in `account/actions.ts`.
    - `changeEmailAction(input)`, which returns `{ sent: string } | { error }`.
    - `changePasswordAction(input)`, which ends with `redirect("/account?saved=password")`.
- Copy and UI (`Compte.dc.html`, R14):
  - h1 « Mon compte ».
  - **Profil**:
    - Field « Pseudo »; the button « Enregistrer » appears once the value changes, is disabled while invalid, and shows the status « Pseudo enregistré. ».
    - The row « Email » with the masked email and the button « Changer » (to `/account/email`).
    - When the email is not verified: « Adresse non confirmée. » and the link-button « Renvoyer le lien », whose status is « Lien envoyé. ».
    - The row « Mot de passe » with « Changer » (to `/account/password`); after a change, the status « Mot de passe changé. ».
    - The row « Langue » with the group « Français » / « English » (`LanguageSwitcher variant="full"`).
  - **Mes récits**: one card per story.
    - The meta line « {date} · {lieu} · {code} », then the text between « ».
    - Hidden stories show « Ce récit a été masqué par la modération. » instead of the text.
    - The buttons « Modifier » (to `/account/stories/<id>?next=/account`) and « Supprimer ». « Supprimer » opens an inline confirmation: « Supprimer ce récit ? », « Oui, supprimer » / « Annuler ».
    - With no story: « Tu n'as pas encore écrit de récit. ».
  - **Mes données**: « Télécharger mes données » (a `download` link to `/api/account/export`), « Me déconnecter » (`logoutAction`), and « Supprimer mon compte » (Task 10).
  - `/account/email`: h1 « Changer d'email », fields « Nouvel email » and « Mot de passe actuel », button « Recevoir un lien de confirmation », hint « Pour continuer : {items}. ».
    - Once sent: « On t'a envoyé un lien à {email}. Ton adresse changera quand tu l'ouvriras. ».
    - Errors: `wrongPassword` « Mot de passe incorrect. »; `sameEmail` « C'est déjà ton adresse. ».
  - `/account/password`: h1 « Changer le mot de passe », fields « Mot de passe actuel » and « Nouveau mot de passe », button « Changer le mot de passe », the same hint pattern, and the `wrongPassword` error.
  - `/confirm-email?token=` (R4): it shows « Ton adresse email a été changée. », « Ce lien n'est plus valable. » or « Cette adresse est déjà utilisée par un autre compte. », with the button « Mon compte ».

- [ ] **Step 1: Tests**
  - `mask-email.test.ts`: `"camille.r@mail.fr"` gives `"c***@mail.fr"`; `"a@b.fr"` gives `"a***@b.fr"`.
  - `profile.test.ts`:
    - `updatePseudonym(U, "Camille")` changes U and U's two holders on two tokens; another user's holder is unchanged.
    - `requestEmailChange` with a wrong password gives `wrongPassword`.
    - With `" New@Mail.fr "`, the mail goes to `new@mail.fr` and its text contains `/confirm-email?token=`.
    - `confirmEmailChange` → U's email is `new@mail.fr` and `emailVerified` is true. Reusing the link gives `invalid`.
    - When another account takes `new@mail.fr` before the confirmation, the result is `emailTaken` and U's email is unchanged.
    - A request for an address that already has an account gives ok and sends no mail.
    - `changePassword` with a wrong current password gives `wrongPassword`. On ok, only the current session remains and the new password verifies.
    - `buildAccountExport`: the profile email is right; the passages include the received one (role `receiver`) and the given one (role `giver`) with their token codes; a story has its 1 version; `JSON.stringify(export)` contains neither `"scrypt$"` nor any `tokenHash`, `browserToken` or `passwordHash` key.
  - `i18n/actions.test.ts`: `setLocale("en")` logged in calls `setUserLocale(U, "en")`; logged out, it does not; `setLocale("de" as never)` does nothing.
  - `export/route.test.ts`: no user gives 401; a user gives 200 with the `Content-Disposition` header matching `/attachment; filename="ricochet-mes-donnees-\d{4}-\d{2}-\d{2}\.json"/`.
- [ ] **Step 2–4:** RED, implement, GREEN.
- [ ] **Step 5: Commit** `feat: add Mon compte with profile, stories and data export`

### Task 10: Account deletion and anonymous holders

**Files:**
- Create:
  - `src/server/account-deletion.ts` (+ db test).
  - `src/app/(main)/account/delete-account.tsx` (client).
- Modify:
  - `prisma/schema.prisma`: `Holder.pseudonym String?`, and `onDelete: Cascade` on the `user` relation of `TokenSubscription`, `PushSubscription` and `Notification`. Migration `account_deletion`.
  - `src/lib/token-view-types.ts`: `receiverName: string | null`, `TokenSummary.holderName: string | null`, and a note that `null` means an anonymous holder.
  - `src/server/token-view.ts` (+ test), `src/server/claim.ts`, `src/server/viewer.ts`, `src/server/accounts.ts`: handle nullable pseudonyms; `null` never counts as a known pseudonym.
  - `src/components/token/history.tsx`, `token-summary.tsx`, `src/app/(main)/account/actions.ts`, `src/lib/auth-input.ts` (`deleteAccountSchema`) and `messages/*.json`.

**Interfaces:**
- Consumes: `verifyPassword`, `getCurrentUser`, `endSession` (Task 1), `recordAuthEvent` (Task 3).
- Produces:
  - `deleteAccount(userId: string, mode: "erase" | "keepAnonymous"): Promise<{ ok: true } | { ok: false; reason: "admin" }>`. A role ADMIN gives `admin`. Otherwise, in one transaction:
    1. In `erase` mode only: delete the stories whose `authorId` is in the user's holders (versions and photos cascade).
    2. `holder.updateMany({ where: { userId }, data: { userId: null, pseudonym: null, browserToken: null } })`.
    3. `user.delete`; every dependent row cascades.
  - `deleteAccountSchema = z.object({ mode: z.enum(["erase", "keepAnonymous"]), currentPassword: z.string().min(1).max(128) })`.
  - `deleteAccountAction(input): Promise<{ error: "invalid" | "wrongPassword" | "admin" }>`. A wrong password records `login:e:<email>` and returns `wrongPassword`. On ok: `endSession()`, then `redirect("/")`.
- Copy and UI:
  - Anonymous names (R13). FR keys under `token`:
    - `anonymous` « Un détenteur anonyme »;
    - `heldByAnonymous` « Détenu par <strong>un détenteur anonyme</strong> »;
    - `history.giverNoteAnonymous` « Le mot d'un détenteur anonyme, qui a donné le jeton »;
    - `addVersion.hintAnonymous` « Tu as donné ce jeton à un détenteur anonyme. Raconte ce moment de ton côté. ».
    - The summary avatar shows no initial for an anonymous holder.
  - Mon compte, « Supprimer mon compte » (`aria-expanded`), opens:
    - « Que deviennent tes récits ? », then two choice buttons « Tout effacer » / « Les garder sans mon nom » (`aria-pressed`).
    - The consequence line for the selected choice:
      - erase: « Tes récits seront effacés. Tes passages resteront, au nom d'« Un détenteur anonyme ». »;
      - keep: « Tes récits resteront, au nom d'« Un détenteur anonyme ». ».
    - Field « Ton mot de passe », then the error-styled button « Supprimer définitivement mon compte ».
    - Hint « Pour supprimer ton compte : {items}. », with the items « choisis ce que deviennent tes récits » and « indique ton mot de passe ».
    - Errors: `wrongPassword` « Mot de passe incorrect. »; `admin` « Un compte admin ne peut pas être supprimé ici. ».

- [ ] **Step 1: Tests** (`account-deletion.test.ts`)
  - Fixture:
    - Token T: A (origin) → U (receiver, RECEIVER story « U récit », edited once so it has 1 version) → B (U is the giver, GIVER story « U mot », B's RECEIVER story « B récit »).
    - U also has a `TokenSubscription(T)`, a `PushSubscription`, a `Notification`, a `Session`, an `EmailToken` and a `TokenLastSeen(T)`.
  - `erase`:
    - The user row is gone, and the counts of all six related tables for U are 0.
    - The stories « U récit » and « U mot » are gone, their version too, and « B récit » remains.
    - T still has 3 passages. Passage U→B keeps `giverId` = U's holder id.
    - U's holder has `userId`, `pseudonym` and `browserToken` all null.
    - `getTokenView` shows `receiverName: null` on passage 2.
  - `keepAnonymous`: both of U's stories remain with the same `authorId`, and the holder is anonymised.
  - An admin user gives `admin`, and nothing changes.
  - `token-view.test.ts` (extended): with an anonymised current holder, `summary.holderName` is `null`.
  - `viewer.test.ts` (extended): after deletion, the old browser hash is no longer current or former (`browserToken` cleared).
- [ ] **Step 2–4:** RED, implement plus `npx prisma migrate dev --name account_deletion`, then GREEN (`npm run typecheck` catches every name display site).
- [ ] **Step 5: Commit** `feat: delete accounts with erase or anonymous stories`

### Task 11: End-to-end account journey, docs and progress

**Files:**
- Create: `e2e/account-journey.spec.ts`.
- Modify:
  - `e2e/fixtures/seed.ts`: two new tokens with no passage, `E2EA-ACCT-5555` and `E2EA-ATCH-6666`, recreated by global-setup.
  - `docs/deploiement.md`:
    - the SMTP section (Brevo or another provider, port 587 STARTTLS or 465);
    - « sans SMTP, aucun email ne part : l'app l'écrit seulement dans les logs, sans le lien »;
    - the first admin (Task 5).
  - `CLAUDE.md`: « 3. Réclamation : **terminé** », « 4. Comptes : **terminé** » (un compte se crée, retrouve ses jetons et suit leur voyage, vérifié par un test e2e) and « 5. Modération : **à démarrer** ».

- [ ] **Step 1: e2e `account-journey.spec.ts`**
  - Setup as in `claim-chain.spec.ts`: one browser context per actor, with geolocation and the stubbed `/api/places/*` routes. Each email is `<actor>-<random>@e2e.ricochet.test`.
  1. Actor A opens `/j/E2EA-ACCT-5555?scan=1` → « Lancer la chaîne ».
     - Pseudo « Amandine », then « Créer un compte » → story → submit.
     - On `/thanks?account=1`, the « Email » field is focused.
     - A fills in email, password and terms, then « Créer mon compte » → `/tokens`.
     - Under « En ce moment » the card shows `E2EA-ACCT-5555` and « Chez toi depuis aujourd'hui ».
  2. A clicks the card: « Ce jeton est entre tes mains », with the pill « Toi » on the passage and no « Je viens de recevoir ce jeton ».
  3. Actor B, logged out, claims `E2EA-ACCT-5555` with the pseudo « Bruno ».
     - A reloads `/tokens`: the card is now under « Passés entre mes mains », with « Maintenant à … » and « 1 nouveau passage ».
     - A opens the token: the state is « Ce jeton a continué sa route ». Back on `/tokens`, there is no « nouveau passage » pill.
  4. A clicks « Modifier mon récit » on the token page, changes the text and saves → the token page shows the new text and « modifié le ».
  5. Actor C claims `E2EA-ATCH-6666` with the pseudo « Chloé », logged out. C then goes to `/login?mode=signup&next=/tokens` and signs up.
     - The attach screen lists `E2EA-ATCH-6666 · Chloé`; « Rattacher à mon compte » → `/tokens` shows the token under « En ce moment ».
  6. A logs out, then opens `/j/E2EA-ACCT-5555/claim?scan=1` in a **new** context and logs in from « Me connecter ».
     - The browser lands back on the claim page at the story step, with « Tu publies en tant que Amandine » and no « changer ».
     - A submits → the 3rd passage; Mes jetons shows the token under « En ce moment ».
  7. A deletes the account from Mon compte with « Les garder sans mon nom » and the password → `/`.
     - B opens `/j/E2EA-ACCT-5555` and sees « Un détenteur anonyme » on A's passages, with A's edited story text still shown.
- [ ] **Step 2:** Everything green locally: `npm run lint && npm run typecheck && npm test && npm run test:e2e && npm run build`.
- [ ] **Step 3: Commit** `test: add end-to-end account journey and update progress`

**Lot done when:** a user creates an account, finds all their tokens in « Mes jetons » and follows their journey, as shown by `account-journey.spec.ts`.
