import { after } from "next/server";
import { createTranslator } from "next-intl";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";
import type { Prisma } from "@/generated/prisma/client";
import { getAppUrl } from "@/lib/app-url";
import { db } from "@/lib/db";
import { renderEmail, type AlertEmailKind } from "./email-templates";
import { describeMailError, sendMail, type MailMessage } from "./mailer";
import { createNotifications, type NewNotification } from "./notifications";
import { getPushPublicKey, sendPushes, type PushDevice, type PushPayload } from "./push";

type Locale = "fr" | "en";

/**
 * What one event sends. Built from live data, after the commit: never a story text, and push and
 * email never carry a pseudonym other than the recipient's own greeting (R4).
 */
export type FanoutPlan = {
  notifications: NewNotification[];
  pushes: { device: PushDevice; payload: PushPayload }[];
  mails: MailMessage[];
};

const MESSAGES = { fr, en } as const;
const empty = (): FanoutPlan => ({ notifications: [], pushes: [], mails: [] });

export async function buildPushPayload(
  kind: AlertEmailKind,
  locale: Locale,
  code: string,
  city?: string,
): Promise<PushPayload> {
  const t = createTranslator({ locale, messages: MESSAGES[locale], namespace: "push" });
  const body = kind === "newPassage" ? t("newPassage", { code, city: city ?? "" }) : t("giverVersion", { code });
  return { title: t("title"), body, url: `/j/${code}`, tag: `token-${code}` };
}

/** What the plan needs to know about a recipient account. */
const recipientSelect = (tokenId: string) =>
  ({
    id: true,
    email: true,
    emailVerified: true,
    alertsEnabled: true,
    locale: true,
    pseudonym: true,
    pseudonymMasked: true,
    tokenSubscriptions: { where: { tokenId }, select: { push: true, email: true, unsubscribeKey: true } },
    pushSubscriptions: { select: { id: true, endpoint: true, p256dh: true, auth: true } },
  }) as const;

type Recipient = {
  id: string;
  email: string;
  emailVerified: boolean;
  alertsEnabled: boolean;
  locale: Locale;
  pseudonym: string;
  pseudonymMasked: boolean;
  tokenSubscriptions: { push: boolean; email: boolean; unsubscribeKey: string }[];
  pushSubscriptions: PushDevice[];
};

/**
 * One centre row per recipient, always; push and email by that account's switches for the token (R1, R5, R7),
 * and never while the account's global alerts switch is off.
 */
async function planFor(
  recipients: Recipient[],
  event: { kind: AlertEmailKind; passageId: string; code: string; city?: string },
): Promise<FanoutPlan> {
  const plan = empty();
  const pushOn = getPushPublicKey() !== null;
  const type = event.kind === "newPassage" ? "NEW_PASSAGE" : "GIVER_VERSION";
  const values: Record<string, string> = event.city === undefined ? { code: event.code } : { code: event.code, city: event.city };

  for (const user of recipients) {
    plan.notifications.push({ userId: user.id, type, targetType: "passage", targetId: event.passageId });
    const sub = user.tokenSubscriptions[0];
    if (!sub || !user.alertsEnabled) continue;
    if (pushOn && sub.push && user.pushSubscriptions.length > 0) {
      const payload = await buildPushPayload(event.kind, user.locale, event.code, event.city);
      for (const device of user.pushSubscriptions) plan.pushes.push({ device, payload });
    }
    if (sub.email && user.emailVerified) {
      // A mail that cannot be built must not cost the other recipients their rows and pushes.
      try {
        const appUrl = getAppUrl();
        const mail = await renderEmail(event.kind, user.locale, {
          pseudonym: user.pseudonymMasked ? null : user.pseudonym,
          link: `${appUrl}/j/${event.code}`,
          unsubscribeLink: `${appUrl}/unsubscribe/${sub.unsubscribeKey}`,
          values,
        });
        plan.mails.push({ to: user.email, ...mail });
      } catch (e) {
        console.error("[notify] mail not built:", describeError(e));
      }
    }
  }
  return plan;
}

/**
 * Every account that received this token (R1), except whoever made the new passage (R3): the new
 * receiver's account and, for a logged-out claim, any account with a holder on this token from the
 * same browser. Deleted accounts are skipped.
 */
export async function planNewPassage(passageId: string): Promise<FanoutPlan> {
  const passage = await db.passage.findUnique({
    where: { id: passageId },
    select: {
      tokenId: true,
      locationLabel: true,
      token: { select: { code: true } },
      receiver: { select: { userId: true, browserToken: true } },
    },
  });
  if (!passage) return empty();
  const { tokenId, receiver } = passage;
  const onThisToken = { receivedPassages: { some: { tokenId } } };
  const madeIt: Prisma.UserWhereInput[] = [];
  if (receiver.userId !== null) madeIt.push({ id: receiver.userId });
  else if (receiver.browserToken !== null) {
    madeIt.push({ holders: { some: { ...onThisToken, browserToken: receiver.browserToken } } });
  }

  const recipients = await db.user.findMany({
    where: {
      deletedAt: null,
      // The receiver of a disputed passage is not part of the chain: they are not told.
      holders: { some: { receivedPassages: { some: { tokenId, disputed: false } } } },
      ...(madeIt.length > 0 ? { NOT: madeIt } : {}),
    },
    select: recipientSelect(tokenId),
    orderBy: { id: "asc" },
  });
  return planFor(recipients, {
    kind: "newPassage",
    passageId,
    code: passage.token.code,
    city: passage.locationLabel,
  });
}

/** The passage's receiver, when that is a live account other than the giver's. */
export async function planGiverVersion(passageId: string): Promise<FanoutPlan> {
  const passage = await db.passage.findUnique({
    where: { id: passageId },
    select: {
      tokenId: true,
      token: { select: { code: true } },
      giver: { select: { userId: true } },
      receiver: { select: { userId: true } },
    },
  });
  const receiverId = passage?.receiver.userId;
  if (!passage || !receiverId || receiverId === passage.giver?.userId) return empty();
  const recipient = await db.user.findFirst({
    where: { id: receiverId, deletedAt: null },
    select: recipientSelect(passage.tokenId),
  });
  if (!recipient) return empty();
  return planFor([recipient], { kind: "giverVersion", passageId, code: passage.token.code });
}

function describeError(e: unknown): string {
  return e instanceof Error ? e.message : "unknown error";
}

/** Centre rows, then pushes, then mails one by one. Each step is isolated and logged; never throws. */
export async function deliverPlan(plan: FanoutPlan): Promise<void> {
  try {
    await createNotifications(db, plan.notifications);
  } catch (e) {
    console.error("[notify] centre rows not written:", describeError(e));
  }
  try {
    await sendPushes(plan.pushes);
  } catch (e) {
    console.error("[notify] pushes not sent:", describeError(e));
  }
  for (const mail of plan.mails) {
    try {
      await sendMail(mail);
    } catch (e) {
      // sendMail throws a summary without recipients; describeMailError keeps it that way.
      console.error("[notify] mail not sent:", describeMailError(e));
    }
  }
}

/** Plans and delivers after the response (R6). Outside a request scope, a detached promise. */
export function notifyInBackground(plan: () => Promise<FanoutPlan>): void {
  const run = () =>
    plan()
      .then(deliverPlan)
      .catch((e: unknown) => console.error("[notify] plan failed:", describeError(e)));
  try {
    after(run);
  } catch {
    void run();
  }
}
