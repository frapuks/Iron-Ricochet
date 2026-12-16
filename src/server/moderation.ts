import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { eraseAccountInTx } from "./account-deletion";
import type { EmailLocale, ModerationEmailKind } from "./email-templates";
import type { MailMessage } from "./mailer";
import { moderationMail, type Recipient } from "./moderation-mail";
import { createNotifications, type NewNotification } from "./notifications";
import {
  actionContextOf,
  availableActions,
  parseQueueKey,
  type DecisionAction,
  type QueueTargetType,
} from "./moderation-queue";

export const DECISION_COMMENT_MAX = 500;

export type DecisionResult =
  | { ok: true; mails: MailMessage[] }
  | { ok: false; reason: "notFound" | "alreadyHandled" | "notApplicable" | "admin" };

type Tx = Prisma.TransactionClient;
type Failure = Extract<DecisionResult, { ok: false }>;
type PendingMail = { kind: ModerationEmailKind; to: Recipient; linkPath?: string };
type Account = { id: string; email: string; locale: EmailLocale; pseudonym: string; pseudonymMasked: boolean };

const fail = (reason: Failure["reason"]): Failure => ({ ok: false, reason });
const accountSelect = { id: true, email: true, locale: true, pseudonym: true, pseudonymMasked: true } as const;

/** A masked pseudonym is never used to greet its owner. */
function recipientOf(account: Account): Recipient {
  return { email: account.email, locale: account.locale, pseudonym: account.pseudonymMasked ? null : account.pseudonym };
}

function normalizeComment(comment: string | null | undefined): string | null {
  return comment?.trim().slice(0, DECISION_COMMENT_MAX) || null;
}

async function setPseudonymMask(tx: Tx, holderId: string, masked: boolean): Promise<void> {
  const holder = await tx.holder.findUnique({
    where: { id: holderId },
    select: { userId: true, browserToken: true, pseudonym: true },
  });
  if (!holder) return;
  if (holder.userId) {
    const user = await tx.user.update({
      where: { id: holder.userId },
      data: { pseudonymMasked: masked },
      select: { pseudonym: true },
    });
    const browsers = await tx.holder.findMany({
      where: { userId: holder.userId, browserToken: { not: null } },
      distinct: ["browserToken"],
      select: { browserToken: true },
    });
    const keys = browsers.flatMap((b) => (b.browserToken ? [b.browserToken] : []));
    // Plus, as without an account, the same browsers' unattached holders under the account's pseudonym:
    // the same person, not attached (yet).
    const sameBrowsers = keys.length > 0 ? [{ userId: null, browserToken: { in: keys }, pseudonym: user.pseudonym }] : [];
    await tx.holder.updateMany({
      where: { OR: [{ userId: holder.userId }, ...sameBrowsers] },
      data: { pseudonymMasked: masked },
    });
    return;
  }
  const sameBrowser =
    holder.browserToken && holder.pseudonym !== null
      ? [{ browserToken: holder.browserToken, userId: null, pseudonym: holder.pseudonym }]
      : [];
  await tx.holder.updateMany({ where: { OR: [{ id: holderId }, ...sameBrowser] }, data: { pseudonymMasked: masked } });
}

/**
 * R7: masks the pseudonym (a flag, the original is kept). For an account: the user, all its holders,
 * and the unattached holders of its browsers under the account's pseudonym. Without an account: the
 * holder, plus the same browser's unattached holders with the same pseudonym.
 */
export async function maskPseudonymInTx(tx: Tx, holderId: string): Promise<void> {
  await setPseudonymMask(tx, holderId, true);
}

/** R7: removes the mask on the same scope as maskPseudonymInTx. */
export async function unmaskPseudonymInTx(tx: Tx, holderId: string): Promise<void> {
  await setPseudonymMask(tx, holderId, false);
}

/**
 * R8: « Supprimer le compte » for a holder without an account: the holder, plus the same browser's
 * unattached holders with the same pseudonym (the R7 scope). Another pseudonym on a shared phone is
 * someone else and is left alone.
 */
async function eraseBrowserHoldersInTx(
  tx: Tx,
  holder: { id: string; browserToken: string | null; pseudonym: string | null },
): Promise<void> {
  // `userId: null` everywhere: a holder attached to an account meanwhile is left to the account.
  const where: Prisma.HolderWhereInput =
    holder.browserToken && holder.pseudonym !== null
      ? { userId: null, OR: [{ id: holder.id }, { browserToken: holder.browserToken, pseudonym: holder.pseudonym }] }
      : { userId: null, id: holder.id };
  await tx.story.deleteMany({ where: { author: where } });
  await tx.holder.updateMany({ where, data: { pseudonym: null, browserToken: null, pseudonymMasked: false } });
}

/**
 * Locks every story that can be the context of a queue item: the story itself, the passage's stories,
 * or the stories of the reported holder (each report's story is written by its subject holder).
 */
async function lockContextStories(tx: Tx, targetType: QueueTargetType, targetId: string): Promise<void> {
  if (targetType === "STORY") {
    await tx.$queryRaw`SELECT id FROM stories WHERE id = ${targetId} FOR UPDATE`;
  } else if (targetType === "PASSAGE") {
    await tx.$queryRaw`SELECT id FROM stories WHERE passage_id = ${targetId} ORDER BY id FOR UPDATE`;
  } else {
    await tx.$queryRaw`SELECT id FROM stories WHERE author_id = ${targetId} ORDER BY id FOR UPDATE`;
  }
}

/**
 * Runs after the decision is committed, so it never throws: a mail that cannot be built is logged and
 * left out, and the others are still returned.
 */
async function buildMails(pending: PendingMail[], values: Record<string, string>): Promise<MailMessage[]> {
  const built = await Promise.allSettled(pending.map((m) => moderationMail(m.kind, m.to, values, m.linkPath)));
  return built.flatMap((r) => {
    if (r.status === "fulfilled") return [r.value];
    console.error("[moderation] could not build a mail:", r.reason instanceof Error ? r.reason.message : "unknown error");
    return [];
  });
}

/**
 * Applies an admin decision to every open report of a queue item (R6), logs it, and returns the
 * mails of R9 for the caller to send. The open reports are locked, so a second decision on the
 * same item waits, then finds nothing open: `alreadyHandled`.
 */
export async function decideReport(
  key: string,
  action: DecisionAction,
  adminId: string,
  comment?: string | null,
  now: Date = new Date(),
): Promise<DecisionResult> {
  const parsed = parseQueueKey(key);
  if (!parsed) return fail("notFound");
  const { targetType, targetId } = parsed;

  const outcome = await db.$transaction(async (tx) => {
    // Lock order story → reports, as in fileReport and deleteStory: a report filed on the story
    // meanwhile is either committed (and locked below) or waits until this decision is done.
    await lockContextStories(tx, targetType, targetId);
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM reports
      WHERE target_type = ${targetType}::report_target_type AND target_id = ${targetId} AND status = 'OPEN'
      ORDER BY id
      FOR UPDATE`;
    if (locked.length === 0) {
      const any = await tx.report.count({ where: { targetType, targetId } });
      return fail(any > 0 ? "alreadyHandled" : "notFound");
    }
    const ids = locked.map((r) => r.id);
    const reports = await tx.report.findMany({
      where: { id: { in: ids } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        email: true,
        locale: true,
        reporterUserId: true,
        story: { select: { id: true, passageId: true, hidden: true, authorRole: true } },
        passage: {
          select: {
            id: true,
            disputed: true,
            token: { select: { code: true } },
            receiver: { select: { user: { select: accountSelect } } },
          },
        },
        subjectHolder: {
          select: {
            id: true,
            userId: true,
            browserToken: true,
            pseudonym: true,
            pseudonymMasked: true,
            user: { select: { ...accountSelect, role: true } },
          },
        },
      },
    });
    const { story, passage, subjectHolder: holder } = reports[0];
    const ctx = actionContextOf(story, passage, holder);
    if (!availableActions(ctx)[action]) return fail("notApplicable");

    // Captured before the change: the author account may be erased below.
    const author = holder.user ? recipientOf(holder.user) : null;
    const pending: PendingMail[] = [];
    const notifications: NewNotification[] = [];
    let erasedUserId: string | null = null;
    switch (action) {
      case "REJECT":
        if (targetType === "STORY" && story?.hidden) {
          await tx.story.update({ where: { id: story.id }, data: { hidden: false } });
        }
        break;
      case "HIDE":
        // On an already hidden story, it confirms the hiding: the author was told at the time.
        if (story && !story.hidden) {
          await tx.story.update({ where: { id: story.id }, data: { hidden: true } });
          if (author) pending.push({ kind: "storyHidden", to: author, linkPath: `/j/${passage.token.code}` });
          if (holder.user) {
            notifications.push({ userId: holder.user.id, type: "STORY_HIDDEN", targetType: "passage", targetId: story.passageId });
          }
        }
        break;
      case "DELETE":
        await tx.story.delete({ where: { id: story!.id } });
        // Without this, the giver could publish the same version again right away.
        if (story!.authorRole === "GIVER") {
          await tx.passage.update({ where: { id: story!.passageId }, data: { giverVersionClosed: true } });
        }
        if (author) pending.push({ kind: "storyDeleted", to: author });
        break;
      case "MARK_DISPUTED": {
        await tx.passage.update({ where: { id: passage.id }, data: { disputed: true } });
        const receiver = passage.receiver.user;
        if (receiver) pending.push({ kind: "passageDisputed", to: recipientOf(receiver) });
        break;
      }
      case "REPLACE_PSEUDONYM":
        // On a pseudonym already masked, it confirms the masking: the author was told at the time.
        if (ctx.author.masked) break;
        await maskPseudonymInTx(tx, holder.id);
        // No greeting with the pseudonym that was just judged inappropriate.
        if (author) pending.push({ kind: "pseudonymReplaced", to: { ...author, pseudonym: null }, linkPath: "/account" });
        break;
      case "DELETE_ACCOUNT":
        // An author already erased: it confirms the erasure, there is nothing left to delete.
        if (ctx.author.pseudonym === null && ctx.author.userId === null) break;
        if (holder.userId) {
          await eraseAccountInTx(tx, holder.userId, "erase");
          erasedUserId = holder.userId;
        } else {
          await eraseBrowserHoldersInTx(tx, holder);
        }
        break;
    }

    const decision = await tx.moderationDecision.create({
      data: {
        adminId,
        action,
        comment: normalizeComment(comment),
        targetType,
        targetId,
        tokenCode: passage.token.code,
        subjectName: holder.pseudonym,
        createdAt: now,
      },
    });
    await tx.report.updateMany({
      where: { id: { in: ids } },
      data: { status: action === "REJECT" ? "REJECTED" : "ACCEPTED", decisionId: decision.id, resolvedAt: now },
    });
    // R8: no mail and no notification for the person whose account was just deleted, even as a reporter.
    const kept = reports.filter((r) => !erasedUserId || r.reporterUserId !== erasedUserId);
    for (const r of kept) {
      if (r.reporterUserId) {
        notifications.push({ userId: r.reporterUserId, type: "REPORT_RESOLVED", targetType: "report", targetId: r.id });
      }
    }
    await createNotifications(tx, notifications, now);
    const reporters = kept.map((r) => ({ email: r.email, locale: r.locale, reporterUserId: r.reporterUserId }));
    return { ok: true as const, tokenCode: passage.token.code, pending, reporters };
  });
  if (!outcome.ok) return outcome;

  // The decision is committed: from here on, a failure only costs mails, never the result.
  // Reporter: the account's email and locale while it exists, else what the report stored.
  const userIds = outcome.reporters.flatMap((r) => (r.reporterUserId ? [r.reporterUserId] : []));
  let found: (Account & { id: string })[] = [];
  try {
    found = await db.user.findMany({ where: { id: { in: userIds } }, select: accountSelect });
  } catch (e) {
    console.error("[moderation] could not read the reporters' accounts:", e instanceof Error ? e.message : "unknown error");
  }
  const accounts = new Map(found.map((u) => [u.id, u]));
  const reporterKind = action === "REJECT" ? "reportRejected" : "reportAccepted";
  const reporterMails: PendingMail[] = outcome.reporters.map((r) => {
    const account = r.reporterUserId ? accounts.get(r.reporterUserId) : undefined;
    return { kind: reporterKind, to: account ? recipientOf(account) : { email: r.email, locale: r.locale, pseudonym: null } };
  });
  // R8: a reporter may be a stranger (the token of the month page has a report button), so their mail
  // never carries the token code. The authors' mails do: they already know it.
  const [toReporters, toAuthors] = await Promise.all([
    buildMails(reporterMails, { decision: action }),
    buildMails(outcome.pending, { code: outcome.tokenCode, decision: action }),
  ]);
  return { ok: true, mails: [...toReporters, ...toAuthors] };
}

/**
 * « Masquer » and « Rétablir » without a report (admin token page). The decision is logged with no
 * report attached; open reports on the target stay open.
 */
export async function decideDirect(
  input: { action: "HIDE" | "RESTORE"; targetType: QueueTargetType; targetId: string },
  adminId: string,
  now: Date = new Date(),
): Promise<DecisionResult> {
  const { action, targetType, targetId } = input;
  if (action === "HIDE" && targetType !== "STORY") return fail("notApplicable");

  const outcome = await db.$transaction(async (tx) => {
    let tokenCode: string;
    let subjectName: string | null;
    const pending: PendingMail[] = [];
    if (targetType === "STORY") {
      await tx.$queryRaw`SELECT id FROM stories WHERE id = ${targetId} FOR UPDATE`;
      const story = await tx.story.findUnique({
        where: { id: targetId },
        select: {
          hidden: true,
          passageId: true,
          author: { select: { pseudonym: true, user: { select: accountSelect } } },
          passage: { select: { token: { select: { code: true } } } },
        },
      });
      if (!story) return fail("notFound");
      const hide = action === "HIDE";
      if (story.hidden === hide) return fail("notApplicable");
      await tx.story.update({ where: { id: targetId }, data: { hidden: hide } });
      if (hide && story.author.user) {
        pending.push({ kind: "storyHidden", to: recipientOf(story.author.user), linkPath: `/j/${story.passage.token.code}` });
        await createNotifications(
          tx,
          [{ userId: story.author.user.id, type: "STORY_HIDDEN", targetType: "passage", targetId: story.passageId }],
          now,
        );
      }
      tokenCode = story.passage.token.code;
      subjectName = story.author.pseudonym;
    } else if (targetType === "PASSAGE") {
      await tx.$queryRaw`SELECT id FROM passages WHERE id = ${targetId} FOR UPDATE`;
      const passage = await tx.passage.findUnique({
        where: { id: targetId },
        select: { disputed: true, token: { select: { code: true } }, receiver: { select: { pseudonym: true } } },
      });
      if (!passage) return fail("notFound");
      if (!passage.disputed) return fail("notApplicable");
      await tx.passage.update({ where: { id: targetId }, data: { disputed: false } });
      tokenCode = passage.token.code;
      subjectName = passage.receiver.pseudonym;
    } else {
      await tx.$queryRaw`SELECT id FROM holders WHERE id = ${targetId} FOR UPDATE`;
      const holder = await tx.holder.findUnique({
        where: { id: targetId },
        select: {
          pseudonym: true,
          pseudonymMasked: true,
          user: { select: { pseudonymMasked: true } },
          receivedPassages: { orderBy: { date: "asc" }, take: 1, select: { token: { select: { code: true } } } },
        },
      });
      if (!holder) return fail("notFound");
      if (!holder.pseudonymMasked && !holder.user?.pseudonymMasked) return fail("notApplicable");
      await unmaskPseudonymInTx(tx, targetId);
      tokenCode = holder.receivedPassages[0]?.token.code ?? "";
      subjectName = holder.pseudonym;
    }
    await tx.moderationDecision.create({
      data: { adminId, action, targetType, targetId, tokenCode: tokenCode || null, subjectName, createdAt: now },
    });
    return { ok: true as const, tokenCode, pending };
  });
  if (!outcome.ok) return outcome;
  return { ok: true, mails: await buildMails(outcome.pending, { code: outcome.tokenCode, decision: action }) };
}

/** Deletes an account from the admin space (`erase`), logged as DELETE_ACCOUNT. Admin accounts are refused. */
export async function deleteUserByAdmin(
  userId: string,
  adminId: string,
  comment?: string | null,
): Promise<{ ok: true } | { ok: false; reason: "notFound" | "admin" }> {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { id: userId }, select: { role: true, pseudonym: true } });
    if (!user) return { ok: false, reason: "notFound" } as const;
    if (user.role === "ADMIN") return { ok: false, reason: "admin" } as const;
    await tx.moderationDecision.create({
      data: { adminId, action: "DELETE_ACCOUNT", comment: normalizeComment(comment), subjectName: user.pseudonym },
    });
    await eraseAccountInTx(tx, userId, "erase");
    return { ok: true } as const;
  });
}
