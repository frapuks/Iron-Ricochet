import { db } from "@/lib/db";
import { normalizeEmail } from "@/lib/auth-input";
import type { ReportData, ReportReasonKey } from "@/lib/report-input";
import type { ReporterRelation, StoryAuthorRole } from "@/generated/prisma/enums";
import { isHolderOf } from "./holder-match";
import type { MailMessage } from "./mailer";
import { moderationMail } from "./moderation-mail";
import { createNotifications } from "./notifications";
import { getViewer, type Viewer } from "./viewer";
import type { ViewerIdentity } from "./viewer-identity";

export const REPORT_PERSON_DAILY_LIMIT = 5;
export const REPORT_DEVICE_DAILY_LIMIT = 10;
export const REPORT_WINDOW_MS = 86_400_000;
export const AUTO_HIDE_DISTINCT_PEOPLE = 3;

type Target = { targetType: "STORY" | "PASSAGE" | "PSEUDONYM"; targetId: string };

/** R1: what a report is about, from the story it was filed on. */
export function reportTargetFor(
  reason: ReportReasonKey,
  story: { id: string; passageId: string; authorId: string; authorRole: StoryAuthorRole },
): Target | null {
  switch (reason) {
    case "PSEUDONYM_INAPPROPRIATE":
      return { targetType: "PSEUDONYM", targetId: story.authorId };
    case "ABUSIVE_CLAIM":
      return story.authorRole === "GIVER" ? null : { targetType: "PASSAGE", targetId: story.passageId };
    default:
      return { targetType: "STORY", targetId: story.id };
  }
}

type HolderRef = { browserToken: string | null; userId: string | null };

/** R4: INVOLVED, then CURRENT_HOLDER, then FORMER_HOLDER, else SCAN. */
export function reporterRelation(
  passage: { giver: HolderRef | null; receiver: HolderRef },
  viewer: Viewer,
  identity: ViewerIdentity,
): ReporterRelation {
  if ((passage.giver && isHolderOf(passage.giver, identity)) || isHolderOf(passage.receiver, identity)) return "INVOLVED";
  if (viewer.isCurrentHolder) return "CURRENT_HOLDER";
  if (viewer.isFormerHolder) return "FORMER_HOLDER";
  return "SCAN";
}

export type FileReportResult =
  | { ok: true; hidden: boolean; mails: MailMessage[] }
  | { ok: false; reason: "notFound" | "emailRequired" | "notAllowed" | "limit" | "already" };

export async function fileReport(
  data: ReportData,
  ctx: { identity: ViewerIdentity; userEmail: string | null; deviceId: string | null; locale: "fr" | "en" },
  now: Date = new Date(),
): Promise<FileReportResult> {
  const { identity } = ctx;
  // The reporter's relation is advisory and needs no lock: it is read before the transaction, so the
  // transaction only ever uses its own connection. Reading through `db` inside it would take a second
  // pool connection while holding the first, and a burst of reports could exhaust the pool.
  const before = await db.story.findUnique({
    where: { id: data.storyId },
    select: {
      passage: {
        select: {
          tokenId: true,
          giver: { select: { browserToken: true, userId: true } },
          receiver: { select: { browserToken: true, userId: true } },
        },
      },
    },
  });
  if (!before) return { ok: false, reason: "notFound" };
  const relation = reporterRelation(before.passage, await getViewer(before.passage.tokenId, identity), identity);

  return db.$transaction(async (tx) => {
    // Fail fast on lock waits instead of consuming the whole transaction timeout.
    await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '5s'");
    // Serialize every report on this story: the hiding count must not race.
    await tx.$queryRaw`SELECT id FROM stories WHERE id = ${data.storyId} FOR UPDATE`;
    const story = await tx.story.findUnique({
      where: { id: data.storyId },
      select: {
        id: true,
        hidden: true,
        passageId: true,
        authorId: true,
        authorRole: true,
        author: { select: { user: { select: { id: true, email: true, locale: true, pseudonym: true, pseudonymMasked: true } } } },
        passage: { select: { disputed: true, token: { select: { code: true } } } },
      },
    });
    if (!story || story.hidden || story.passage.disputed) return { ok: false, reason: "notFound" } as const;

    const target = reportTargetFor(data.reason, story);
    if (!target) return { ok: false, reason: "notAllowed" } as const;

    let email: string;
    let reporterKey: string;
    if (identity.user && ctx.userEmail) {
      email = ctx.userEmail;
      reporterKey = `u:${identity.user.id}`;
    } else {
      if (!data.email) return { ok: false, reason: "emailRequired" } as const;
      email = normalizeEmail(data.email);
      reporterKey = `e:${email}`;
    }
    const deviceId = ctx.deviceId ?? "anonymous";

    const since = new Date(now.getTime() - REPORT_WINDOW_MS);
    // Sequential: a transaction holds one connection, which runs one query at a time.
    const personCount = await tx.report.count({ where: { reporterKey, createdAt: { gt: since } } });
    const deviceCount = await tx.report.count({ where: { deviceId, createdAt: { gt: since } } });
    const duplicate = await tx.report.findFirst({
      where: { reporterKey, targetType: target.targetType, targetId: target.targetId, status: "OPEN" },
      select: { id: true },
    });
    if (personCount >= REPORT_PERSON_DAILY_LIMIT || deviceCount >= REPORT_DEVICE_DAILY_LIMIT) {
      return { ok: false, reason: "limit" } as const;
    }
    if (duplicate) return { ok: false, reason: "already" } as const;

    await tx.report.create({
      data: {
        targetType: target.targetType,
        targetId: target.targetId,
        storyId: story.id,
        passageId: story.passageId,
        subjectHolderId: story.authorId,
        reporterUserId: identity.user && ctx.userEmail ? identity.user.id : null,
        reporterKey,
        deviceId,
        locale: ctx.locale,
        email,
        relation,
        reason: data.reason,
        explanation: data.explanation,
        status: "OPEN",
      },
    });

    let hide = data.reason === "CONCERNS_ME";
    if (!hide && target.targetType === "STORY" && data.reason === "INAPPROPRIATE") {
      const people = await tx.report.groupBy({
        by: ["reporterKey"],
        where: { storyId: story.id, targetType: "STORY", reason: "INAPPROPRIATE", status: "OPEN" },
      });
      hide = people.length >= AUTO_HIDE_DISTINCT_PEOPLE;
    }
    if (!hide || target.targetType !== "STORY") return { ok: true, hidden: false, mails: [] } as const;

    // The story is visible here (checked under the lock), so this report is the one that hides it.
    await tx.story.update({ where: { id: story.id }, data: { hidden: true } });
    const account = story.author.user;
    if (account) {
      await createNotifications(
        tx,
        [{ userId: account.id, type: "STORY_HIDDEN", targetType: "passage", targetId: story.passageId }],
        now,
      );
    }
    const mails: MailMessage[] = account
      ? [
          await moderationMail(
            "storyHidden",
            // A masked pseudonym is never used to greet its owner.
            { email: account.email, locale: account.locale, pseudonym: account.pseudonymMasked ? null : account.pseudonym },
            { code: story.passage.token.code },
            `/j/${story.passage.token.code}`,
          ),
        ]
      : [];
    return { ok: true, hidden: true, mails } as const;
  }, { timeout: 10_000 });
}
