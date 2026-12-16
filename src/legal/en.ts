import { FIGURES as F, LEGAL_UPDATED, REPO_URL, TO_FILL } from "./constants";
import type { LegalDoc, LegalFacts, LegalKind } from "./types";

const fill = (value: string | null) => value ?? TO_FILL.en;
const c = F.cookies;
const hours = (n: number) => (n === 1 ? "1 hour" : `${n} hours`);
const years = (n: number) => (n === 1 ? "1 year" : `${n} years`);

export const en: Record<LegalKind, (f: LegalFacts) => LegalDoc> = {
  legal: (f) => ({
    title: "Legal notice",
    updated: LEGAL_UPDATED,
    sections: [
      {
        id: "publisher",
        heading: "Publisher",
        blocks: [
          { p: `Ricochet is a personal project, published by a private individual, on a non-professional basis and without any payment: ${fill(f.publisher)}, ${fill(f.address)}.` },
          { p: `Director of publication: ${fill(f.publisher)}.` },
        ],
      },
      {
        id: "host",
        heading: "Hosting",
        blocks: [{ p: `The site is hosted by: ${fill(f.host)}.` }],
      },
      {
        id: "contact",
        heading: "Contact",
        blocks: [{ p: `For any question, write to: ${fill(f.contactEmail)}.` }],
      },
      {
        id: "moderation",
        heading: "Moderation",
        blocks: [
          { p: "Every story has a “Report” button, which you can use with or without an account. A story reported with the reason “This story is about me” is hidden at once, even before anyone reviews it." },
          { p: `The admins review every report. The target handling time is ${hours(F.moderationHours)}.` },
        ],
      },
      {
        id: "source",
        heading: "Source code",
        blocks: [{ p: `Ricochet is free software, released under the AGPL-3.0 licence. Its source code is available here: ${REPO_URL}.` }],
      },
      {
        id: "maps",
        heading: "Maps",
        blocks: [
          { p: "The maps use data © OpenStreetMap contributors, available under the ODbL (Open Database License)." },
          { p: "Place search uses Nominatim, OpenStreetMap’s search service." },
        ],
      },
    ],
  }),

  privacy: (f) => ({
    title: "Privacy policy",
    updated: LEGAL_UPDATED,
    sections: [
      {
        id: "controller",
        heading: "Who is responsible for your data",
        blocks: [
          { p: `The data controller is the publisher of the site: ${fill(f.publisher)}, ${fill(f.address)}.` },
          { p: `For any question about your data, write to: ${fill(f.contactEmail)}.` },
        ],
      },
      {
        id: "data",
        heading: "The data Ricochet keeps",
        blocks: [
          { p: "Ricochet keeps only what it needs to trace the journey of the tokens:" },
          {
            list: [
              "if you create an account: your email, your password (stored only in hashed form, nobody can read it back), your nickname, your language, whether your email is confirmed, the date of your last visit to each of your tokens, your login sessions (a fingerprint of their key and the date of your last visit) and, during an email change, the new address waiting for confirmation;",
              "without an account: the nickname you choose, and a key stored in your browser (a cookie) that recognises you as a holder;",
              "for each passage: the date, the place (an exact point or just the city; you can move the point to stay discreet) and whether you agreed to the token of the month;",
              "your stories, and their earlier versions when you edit them;",
              "when you report something: your email, your explanation, your link with the token and your device’s anonymous identifier;",
              "when you write to us from My account (“More options › Write to us”): your message, its subject, your nickname and your email are sent to us by email, so we can reply. The site itself does not keep them;",
              "if you have an account: your notifications, your alert settings token by token, and the push subscriptions of the devices where you turned them on;",
              "anti-abuse counters, tied to your device’s anonymous identifier or to the email address you typed: token searches that found nothing, login attempts, emails sent and « Write to us » messages;",
              "the moderation log: every admin decision (action, date, content concerned). It keeps the name shown at the time of the decision, even if the account is deleted later.",
            ],
          },
          { p: `The app never stores your IP address. The server in front of it (the reverse proxy) keeps technical logs (IP address, page requested, date and browser) for ${F.proxyLogDays} days, to diagnose outages and attacks.` },
        ],
      },
      {
        id: "purposes",
        heading: "Why, and on what basis",
        blocks: [
          {
            list: [
              "running Ricochet (tracing the journey of the tokens, managing your account, sending you the emails about it): this is the performance of the terms of use you accept;",
              "publishing your pseudonym and your story on the token of the month page, and sending you push notifications: only with your consent;",
              "limiting abuse, moderating content and protecting the site: this is the legitimate interest of Ricochet and its users.",
            ],
          },
        ],
      },
      {
        id: "visibility",
        heading: "Who sees what",
        blocks: [
          {
            list: [
              "the current and former holders of a token see its whole history: nicknames, dates, places and stories;",
              "someone who scans the token, or types its identifier, sees it too, at the time of the scan;",
              "the site’s admins, for moderation: they can look at a token’s history, reported content, earlier versions of stories and accounts (email included);",
              "apart from them, nobody else has access, except for the token of the month.",
            ],
          },
          { p: "Each month, a token is drawn at random and its page becomes public: this is the token of the month. It shows only the passages whose author agreed. The others only appear as “a good deed in <city>”, with the date. The giver’s note is never published there, and the places on the map are rounded to about 1 km." },
        ],
      },
      {
        id: "cookies",
        heading: "Cookies",
        blocks: [
          { p: "Ricochet uses only five cookies, all needed for the site to work. That is why there is no banner to accept. No audience measurement, advertising or tracking cookie." },
          {
            list: [
              `${c.device.name}: an anonymous identifier of your device, to limit abuse. ${c.device.days} days.`,
              `${c.holder.name}: a key that remembers the passages recorded from this browser, to recognise you as a holder and offer to attach them to an account. ${c.holder.days} days, renewed at each recording. Deleted when you log out, unless it still holds passages not yet attached to an account.`,
              `${c.session.name}: keeps you logged in to your account. ${c.session.days} days, renewed at each visit.`,
              `${c.locale.name}: the language you chose. ${c.locale.days} days.`,
              `${c.theme.name}: the theme you chose (light, dark or automatic). ${c.theme.days} days.`,
            ],
          },
          { p: "The site’s fonts are served by Ricochet itself." },
        ],
      },
      {
        id: "recipients",
        heading: "Who receives data",
        blocks: [
          { p: "Your data is never sold or used for advertising. A few technical services receive part of it:" },
          {
            list: [
              "the OpenStreetMap tile servers (OpenStreetMap Foundation, OSMF): your browser asks them directly for the map images, so they receive your IP address;",
              `Nominatim (OpenStreetMap Foundation): when you search for a city, it receives only the text you typed. When you place or move the point (your own position included), it receives that point rounded to ${F.nominatimDecimals} decimals (about 100 m), to find the city. Everything goes through Ricochet’s server: Nominatim never receives your IP address;`,
              "the email delivery service: Brevo, a French company whose servers are in the European Union. It receives your email address and the content of the emails;",
              "the backup storage: Backblaze, in its European Union region. It keeps an encrypted copy of the database;",
              "if you turn on push notifications, your browser’s push service: Google (Chrome, Android), Mozilla (Firefox), Microsoft (Edge, Windows) or Apple (Safari, iPhone). It receives an encrypted notification and your device’s subscription address. Some of these services are located outside the European Union;",
              `the site’s host: ${fill(f.host)}.`,
            ],
          },
        ],
      },
      {
        id: "retention",
        heading: "How long",
        blocks: [
          {
            list: [
              "your account: until you delete it;",
              `your login sessions: ${F.sessionDays} days after your last visit;`,
              `links sent by email: ${hours(F.resetLinkHours)} to change your password, ${F.verifyLinkDays} days to confirm your address, ${hours(F.changeEmailLinkHours)} to change your email. They are deleted when they expire, or ${hours(F.usedLinkHours)} after being used;`,
              `notifications: ${F.notificationDays} days;`,
              "push subscriptions: until you turn them off on the device, the push service reports them as expired, or you delete your account;",
              `anti-abuse counters: they only count over ${hours(F.antiAbuseHours)}, and are deleted by the next day at the latest;`,
              "cookies: see the list above;",
              `reports: until the admins decide, then ${years(F.reportYears)};`,
              `the moderation log, with the name shown at the time of each decision: ${years(F.moderationLogYears)};`,
              `database backups: ${F.backupDays} days. Deleted data therefore also leaves the backups after ${F.backupDays} days;`,
              "passages stay in the chain, so as not to break it. If you delete your account, they appear under the name “An anonymous holder”.",
            ],
          },
        ],
      },
      {
        id: "rights",
        heading: "Your rights",
        blocks: [
          { p: "You can access your data, correct it, erase it, object to its use, restrict its use and get it back (portability):" },
          {
            list: [
              "from My account: “More options › Download my data” gives you a copy of your data, and you can edit your nickname and your email; your stories are edited from each token’s page;",
              "“Delete my account” gives you two choices: erase everything (your stories disappear, only your passages stay, under the name “An anonymous holder”), or leave your stories anonymously. Either way, the reports you filed keep the email you gave, and the moderation log keeps the name shown at the time of each decision;",
              "on a story about you, “Report”, then “This story is about me”, hides it at once;",
              `without an account, write to: ${fill(f.contactEmail)}.`,
            ],
          },
          { p: "To withdraw your consent to the token of the month for a passage, delete its story from My account, or write to the contact address." },
          { p: "If you believe your rights are not respected, you can lodge a complaint with the CNIL, the French data protection authority (cnil.fr)." },
        ],
      },
      {
        id: "minors",
        heading: "Minimum age",
        blocks: [
          { p: `Ricochet is open from ${F.minAge} years old, or younger with a parent’s consent. You are asked to confirm this when you create an account, and each time you record a passage with just a nickname.` },
        ],
      },
      {
        id: "security",
        heading: "Security",
        blocks: [
          { p: `The site is served over HTTPS. Passwords are stored only in hashed form. The ${c.device.name}, ${c.holder.name} and ${c.session.name} cookies are “httpOnly”: the page’s scripts cannot read them.` },
        ],
      },
    ],
  }),

  terms: (f) => ({
    title: "Terms of use",
    updated: LEGAL_UPDATED,
    sections: [
      {
        id: "purpose",
        heading: "What Ricochet is",
        blocks: [
          { p: "Ricochet traces the journey of good deed tokens. When you do a good deed, you give a token. The person you helped scans it, tells the good deed they received, then passes it on in turn." },
          { p: "The service is free, and there is nothing to win: no points, no ranking, no badge. By using the site, you accept these terms." },
        ],
      },
      {
        id: "access",
        heading: "Who can use it",
        blocks: [
          { p: `Ricochet is open from ${F.minAge} years old, or younger with a parent’s consent. You can record a passage without an account, with just a nickname.` },
        ],
      },
      {
        id: "accounts",
        heading: "Your account",
        blocks: [
          { p: "One account per person. Keep your password to yourself. Your nickname is just a display name: it is not reserved, two people can have the same one." },
        ],
      },
      {
        id: "content",
        heading: "What you write",
        blocks: [
          {
            list: [
              "you are responsible for what you write;",
              "do not write personal information about other people (full name, address, phone number…) without their consent, and nothing illegal;",
              "your story is visible to the holders of the token and to the people who scan it. It appears on the token of the month page only if you agreed;",
              "stories are not translated: they are shown in the language they were written in;",
              "you can edit your stories at any time. The mention “edited” is then shown, and the earlier versions stay visible to the admins.",
            ],
          },
        ],
      },
      {
        id: "token-of-the-month",
        heading: "Token of the month",
        blocks: [
          { p: "Each month, a token is drawn at random and its page becomes public until the end of the month. Only the passages whose author agreed show their nickname and story there. The others only appear as “a good deed in <city>”, with the date. Content hidden by moderation stays hidden there." },
        ],
      },
      {
        id: "moderation",
        heading: "Moderation",
        blocks: [
          {
            list: [
              "every story has a “Report” button, with or without an account. The reasons: inappropriate content, inappropriate nickname, “This story is about me”, abusive claim or other. An explanation is always required;",
              `${F.reportsPerDay} reports at most per person and per day;`,
              "“This story is about me” hides the story at once, even before it is checked;",
              `content reported as inappropriate by ${F.autoHideReports} different people is hidden automatically;`,
              `the admins review every report, aiming for ${hours(F.moderationHours)}. They can dismiss the report, hide or delete the content, mark a passage as disputed, replace a nickname with a “hidden” mention, or delete an account after repeated abuse.`,
            ],
          },
        ],
      },
      {
        id: "tokens",
        heading: "The physical token",
        blocks: [
          { p: "The token belongs to nobody: it travels. Whoever holds it can record it by scanning it." },
          { p: "An abusive claim (made without receiving the token) can be reported. Moderation then marks the passage as “disputed” and hides its content. The passage stays in the chain, and the person who really has the token can record it again." },
        ],
      },
      {
        id: "notifications",
        heading: "Notifications",
        blocks: [
          { p: "Notifications are off by default. For each token you have held, you can turn on a notification on your device and/or an email for each new passage, then turn them off whenever you like." },
        ],
      },
      {
        id: "liability",
        heading: "Liability",
        blocks: [
          { p: "Ricochet is provided as is, without any guarantee. The site is hosted by a private individual: it may be unavailable, slow down or stop, without notice." },
        ],
      },
      {
        id: "deletion",
        heading: "Deleting your account",
        blocks: [
          { p: "You can delete your account at any time from My account, as you choose: erase everything (your stories disappear, your passages stay under the name “An anonymous holder”), or leave your stories anonymously, so as not to impoverish the chain. Either way, the reports you filed keep the email you gave, and the moderation log keeps the name shown at the time of each decision." },
        ],
      },
      {
        id: "changes",
        heading: "Changes",
        blocks: [
          { p: "These terms may change. The date of the last update is shown at the top of this page." },
        ],
      },
      {
        id: "law",
        heading: "Applicable law",
        blocks: [
          { p: `These terms are governed by French law. If there is a disagreement, let’s first look for a solution together: write to ${fill(f.contactEmail)}.` },
        ],
      },
    ],
  }),
};
