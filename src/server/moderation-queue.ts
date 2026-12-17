import { db } from "@/lib/db";
import type { ReportReasonKey } from "@/lib/report-input";
import type { ModerationAction, ReporterRelation } from "@/generated/prisma/enums";

export type QueueTargetType = "STORY" | "PASSAGE" | "PSEUDONYM";
export type DecisionAction = "REJECT" | "HIDE" | "DELETE" | "MARK_DISPUTED" | "REPLACE_PSEUDONYM" | "DELETE_ACCOUNT";
export type AuthorLink = "ORIGIN" | "RECEIVER" | "GIVER" | "CURRENT_HOLDER";

const TARGET_TYPES: readonly string[] = ["STORY", "PASSAGE", "PSEUDONYM"];
const EXCERPT_LENGTH = 80;

export function queueKey(targetType: QueueTargetType, targetId: string): string {
  return `${targetType}.${targetId}`;
}

export function parseQueueKey(key: unknown): { targetType: QueueTargetType; targetId: string } | null {
  if (typeof key !== "string") return null;
  const dot = key.indexOf(".");
  if (dot < 0) return null;
  const targetType = key.slice(0, dot);
  const targetId = key.slice(dot + 1);
  if (!TARGET_TYPES.includes(targetType) || targetId.length === 0 || targetId.length > 64) return null;
  return { targetType: targetType as QueueTargetType, targetId };
}

export type QueueItem = {
  key: string;
  targetType: QueueTargetType;
  reason: ReportReasonKey;
  hidden: boolean;
  count: number;
  firstAt: Date;
  lastAt: Date;
  tokenCode: string;
  excerpt: { kind: "story"; text: string } | { kind: "pseudonym"; text: string } | { kind: "deleted" };
};

function cut(text: string): string {
  return text.length > EXCERPT_LENGTH ? `${text.slice(0, EXCERPT_LENGTH)}…` : text;
}

/** For a story group, the most telling reason; other groups have a single reason. */
function groupReason(targetType: QueueTargetType, reasons: ReportReasonKey[]): ReportReasonKey {
  if (targetType === "STORY") {
    for (const r of ["CONCERNS_ME", "INAPPROPRIATE", "OTHER"] as const) if (reasons.includes(r)) return r;
  }
  return reasons[0];
}

type GroupContext = {
  story: { text: string; hidden: boolean } | null;
  passage: { disputed: boolean };
  subjectHolder: { pseudonym: string | null; pseudonymMasked: boolean };
};

function groupHidden(targetType: QueueTargetType, first: GroupContext): boolean {
  if (targetType === "STORY") return first.story?.hidden ?? false;
  if (targetType === "PASSAGE") return first.passage.disputed;
  return first.subjectHolder.pseudonymMasked;
}

export async function listQueue(): Promise<QueueItem[]> {
  const rows = await db.report.findMany({
    where: { status: "OPEN", targetType: { in: ["STORY", "PASSAGE", "PSEUDONYM"] } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      targetType: true,
      targetId: true,
      reason: true,
      createdAt: true,
      story: { select: { text: true, hidden: true } },
      passage: { select: { disputed: true, token: { select: { code: true } } } },
      subjectHolder: { select: { pseudonym: true, pseudonymMasked: true } },
    },
  });
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    const key = queueKey(row.targetType as QueueTargetType, row.targetId);
    const list = groups.get(key);
    if (list) list.push(row);
    else groups.set(key, [row]);
  }
  const items: QueueItem[] = [];
  for (const [key, list] of groups) {
    const first = list[0];
    const targetType = first.targetType as QueueTargetType;
    let excerpt: QueueItem["excerpt"];
    if (targetType === "PSEUDONYM") {
      excerpt = first.subjectHolder.pseudonym ? { kind: "pseudonym", text: cut(first.subjectHolder.pseudonym) } : { kind: "deleted" };
    } else {
      excerpt = first.story ? { kind: "story", text: cut(first.story.text) } : { kind: "deleted" };
    }
    items.push({
      key,
      targetType,
      reason: groupReason(targetType, list.map((r) => r.reason)),
      hidden: groupHidden(targetType, first),
      count: list.length,
      firstAt: first.createdAt,
      lastAt: list[list.length - 1].createdAt,
      tokenCode: first.passage.token.code,
      excerpt,
    });
  }
  return items.sort((a, b) => Number(b.hidden) - Number(a.hidden) || a.firstAt.getTime() - b.firstAt.getTime());
}

export async function queueSummary(): Promise<{ count: number; oldest: Date | null }> {
  const groups = await db.report.groupBy({
    by: ["targetType", "targetId"],
    where: { status: "OPEN" },
    _min: { createdAt: true },
  });
  let oldest: Date | null = null;
  for (const g of groups) {
    const at = g._min.createdAt;
    if (at && (!oldest || at < oldest)) oldest = at;
  }
  return { count: groups.length, oldest };
}

export type ActionContext = {
  storyExists: boolean;
  passageDisputed: boolean;
  author: { pseudonym: string | null; masked: boolean; userId: string | null; isAdmin: boolean };
};

/** The R6 context of a record, from its oldest open report: story, passage and author holder. */
export function actionContextOf(
  story: object | null,
  passage: { disputed: boolean },
  holder: {
    pseudonym: string | null;
    pseudonymMasked: boolean;
    userId: string | null;
    user: { role: "USER" | "ADMIN"; pseudonymMasked: boolean } | null;
  },
): ActionContext {
  return {
    storyExists: story !== null,
    passageDisputed: passage.disputed,
    author: {
      pseudonym: holder.pseudonym,
      // An account's mask covers all its holders.
      masked: holder.pseudonymMasked || (holder.user?.pseudonymMasked ?? false),
      userId: holder.userId,
      isAdmin: holder.user?.role === "ADMIN",
    },
  };
}

/** R6: which decision buttons are enabled. */
export function availableActions(ctx: ActionContext): Record<DecisionAction, boolean> {
  const { author } = ctx;
  return {
    REJECT: true,
    HIDE: ctx.storyExists,
    DELETE: ctx.storyExists,
    MARK_DISPUTED: !ctx.passageDisputed,
    // On a pseudonym already masked, or an author already erased (by another report, or by
    // themselves), these confirm what was done: the report can be closed with the right answer.
    REPLACE_PSEUDONYM: author.pseudonym !== null,
    DELETE_ACCOUNT: !author.isAdmin,
  };
}

export type ReportRecord = {
  key: string;
  targetType: QueueTargetType;
  reason: ReportReasonKey;
  hidden: boolean;
  count: number;
  token: { code: string };
  passage: { id: string; date: string; locationLabel: string; disputed: boolean };
  content:
    | {
        kind: "story";
        storyId: string;
        role: "ORIGIN" | "RECEIVER" | "GIVER";
        text: string;
        editedAt: Date | null;
        versions: { text: string; createdAt: Date }[];
      }
    | { kind: "deleted" };
  reports: {
    id: string;
    reason: ReportReasonKey;
    explanation: string;
    createdAt: Date;
    email: string;
    reporterName: string | null;
    relation: ReporterRelation;
    history: { total: number; accepted: number; rejected: number };
  }[];
  author: {
    holderId: string;
    pseudonym: string | null;
    masked: boolean;
    account: { id: string; email: string } | null;
    links: AuthorLink[];
    published: number;
    received: {
      createdAt: Date;
      reason: ReportReasonKey;
      status: "OPEN" | "REJECTED" | "ACCEPTED";
      action: ModerationAction | null;
    }[];
    disputedPassages: number;
  };
  available: Record<DecisionAction, boolean>;
};

export async function getReportRecord(key: string): Promise<ReportRecord | null> {
  const parsed = parseQueueKey(key);
  if (!parsed) return null;
  const { targetType, targetId } = parsed;
  const reports = await db.report.findMany({
    where: { targetType, targetId, status: "OPEN" },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      reason: true,
      explanation: true,
      createdAt: true,
      email: true,
      relation: true,
      reporterKey: true,
      reporterUser: { select: { pseudonym: true } },
      story: {
        select: {
          id: true,
          authorRole: true,
          text: true,
          hidden: true,
          editedAt: true,
          versions: { select: { text: true, createdAt: true }, orderBy: { createdAt: "asc" } },
        },
      },
      passage: {
        select: {
          id: true,
          tokenId: true,
          giverId: true,
          receiverId: true,
          type: true,
          date: true,
          locationLabel: true,
          disputed: true,
          token: { select: { code: true } },
        },
      },
      subjectHolder: {
        select: {
          id: true,
          userId: true,
          pseudonym: true,
          pseudonymMasked: true,
          user: { select: { id: true, email: true, role: true, pseudonymMasked: true } },
        },
      },
    },
  });
  if (reports.length === 0) return null;
  const first = reports[0];
  const { story, passage, subjectHolder: holder } = first;

  // Reporter history: the same reporter's other reports, outside this group.
  const keys = [...new Set(reports.map((r) => r.reporterKey))];
  const past = await db.report.groupBy({
    by: ["reporterKey", "status"],
    where: { reporterKey: { in: keys }, NOT: { targetType, targetId } },
    _count: { _all: true },
  });
  const historyOf = (reporterKey: string) => {
    const h = { total: 0, accepted: 0, rejected: 0 };
    for (const g of past) {
      if (g.reporterKey !== reporterKey) continue;
      h.total += g._count._all;
      if (g.status === "ACCEPTED") h.accepted += g._count._all;
      if (g.status === "REJECTED") h.rejected += g._count._all;
    }
    return h;
  };

  // R14: the author scope is every holder of the account, or the single holder.
  const scope = holder.userId
    ? (await db.holder.findMany({ where: { userId: holder.userId }, select: { id: true } })).map((h) => h.id)
    : [holder.id];
  const [published, received, disputedPassages, latest] = await Promise.all([
    db.story.count({ where: { authorId: { in: scope } } }),
    db.report.findMany({
      where: { subjectHolderId: { in: scope }, NOT: { targetType, targetId } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { createdAt: true, reason: true, status: true, decision: { select: { action: true } } },
    }),
    db.passage.count({ where: { receiverId: { in: scope }, disputed: true } }),
    db.passage.findFirst({
      where: { tokenId: passage.tokenId, disputed: false },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      select: { receiverId: true },
    }),
  ]);

  const links: AuthorLink[] = [];
  if (passage.receiverId === holder.id) links.push(passage.type === "ORIGIN" ? "ORIGIN" : "RECEIVER");
  else if (passage.giverId === holder.id) links.push("GIVER");
  if (latest?.receiverId === holder.id) links.push("CURRENT_HOLDER");

  const ctx = actionContextOf(story, passage, holder);
  const masked = ctx.author.masked;
  const reasons = reports.map((r) => r.reason);
  return {
    key: queueKey(targetType, targetId),
    targetType,
    reason: groupReason(targetType, reasons),
    hidden: groupHidden(targetType, { story, passage, subjectHolder: holder }),
    count: reports.length,
    token: { code: passage.token.code },
    passage: {
      id: passage.id,
      date: passage.date.toISOString().slice(0, 10),
      locationLabel: passage.locationLabel,
      disputed: passage.disputed,
    },
    content: story
      ? {
          kind: "story",
          storyId: story.id,
          role: story.authorRole,
          text: story.text,
          editedAt: story.editedAt,
          versions: story.versions,
        }
      : { kind: "deleted" },
    reports: [...reports].reverse().map((r) => ({
      id: r.id,
      reason: r.reason,
      explanation: r.explanation,
      createdAt: r.createdAt,
      email: r.email,
      reporterName: r.reporterUser?.pseudonym ?? null,
      relation: r.relation,
      history: historyOf(r.reporterKey),
    })),
    author: {
      holderId: holder.id,
      pseudonym: holder.pseudonym,
      masked,
      account: holder.user ? { id: holder.user.id, email: holder.user.email } : null,
      links,
      published,
      received: received.map((r) => ({
        createdAt: r.createdAt,
        reason: r.reason,
        status: r.status,
        action: r.decision?.action ?? null,
      })),
      disputedPassages,
    },
    available: availableActions(ctx),
  };
}
