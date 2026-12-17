import { db } from "@/lib/db";
import type { ReportReasonKey } from "@/lib/report-input";
import type { ModerationAction, PassageType, ReportStatus, StoryAuthorRole } from "@/generated/prisma/enums";
import { queueKey } from "./moderation-queue";

// Admin pages only: this module returns original pseudonyms, emails and hidden texts.

export type AdminHolder = {
  id: string;
  pseudonym: string | null;
  masked: boolean;
  account: { id: string; email: string } | null;
};

export type AdminTokenView = {
  code: string;
  passages: {
    id: string;
    type: PassageType;
    date: string;
    locationLabel: string;
    disputed: boolean;
    receiver: AdminHolder;
    giver: AdminHolder | null;
    stories: {
      id: string;
      role: StoryAuthorRole;
      text: string;
      hidden: boolean;
      editedAt: Date | null;
      versions: { text: string; createdAt: Date }[];
      openReportKey: string | null;
    }[];
  }[];
};

const holderSelect = {
  id: true,
  pseudonym: true,
  pseudonymMasked: true,
  user: { select: { id: true, email: true } },
} as const;

type HolderRow = { id: string; pseudonym: string | null; pseudonymMasked: boolean; user: { id: string; email: string } | null };

function toAdminHolder(h: HolderRow): AdminHolder {
  return { id: h.id, pseudonym: h.pseudonym, masked: h.pseudonymMasked, account: h.user };
}

/** `code` must be canonical (see normalizeTokenCode). Passage order as getTokenView: newest first, origin last. */
export async function getAdminTokenView(code: string): Promise<AdminTokenView | null> {
  const token = await db.token.findUnique({
    where: { code },
    select: {
      passages: {
        select: {
          id: true,
          type: true,
          date: true,
          createdAt: true,
          locationLabel: true,
          disputed: true,
          receiver: { select: holderSelect },
          giver: { select: holderSelect },
          stories: {
            select: {
              id: true,
              authorRole: true,
              text: true,
              hidden: true,
              editedAt: true,
              versions: { select: { text: true, createdAt: true }, orderBy: { createdAt: "asc" } },
            },
          },
        },
      },
    },
  });
  if (!token) return null;

  const storyIds = token.passages.flatMap((p) => p.stories.map((s) => s.id));
  const open = storyIds.length
    ? await db.report.findMany({
        where: { targetType: "STORY", targetId: { in: storyIds }, status: "OPEN" },
        select: { targetId: true },
        distinct: ["targetId"],
      })
    : [];
  const openIds = new Set(open.map((r) => r.targetId));

  const sorted = [...token.passages].sort((a, b) => {
    if ((a.type === "ORIGIN") !== (b.type === "ORIGIN")) return a.type === "ORIGIN" ? 1 : -1;
    return b.date.getTime() - a.date.getTime() || b.createdAt.getTime() - a.createdAt.getTime();
  });

  return {
    code,
    passages: sorted.map((p) => ({
      id: p.id,
      type: p.type,
      date: p.date.toISOString().slice(0, 10),
      locationLabel: p.locationLabel,
      disputed: p.disputed,
      receiver: toAdminHolder(p.receiver),
      giver: p.giver ? toAdminHolder(p.giver) : null,
      stories: p.stories.map((s) => ({
        id: s.id,
        role: s.authorRole,
        text: s.text,
        hidden: s.hidden,
        editedAt: s.editedAt,
        versions: s.versions,
        openReportKey: openIds.has(s.id) ? queueKey("STORY", s.id) : null,
      })),
    })),
  };
}

export async function searchUsers(
  q: string,
): Promise<{ id: string; email: string; pseudonym: string; role: "USER" | "ADMIN"; createdAt: Date }[]> {
  const term = q.trim();
  if (term.length < 2) return [];
  return db.user.findMany({
    where: {
      OR: [
        { email: { contains: term, mode: "insensitive" } },
        { pseudonym: { contains: term, mode: "insensitive" } },
      ],
    },
    select: { id: true, email: true, pseudonym: true, role: true, createdAt: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 20,
  });
}

export type AdminUser = {
  id: string;
  email: string;
  pseudonym: string;
  pseudonymMasked: boolean;
  role: "USER" | "ADMIN";
  emailVerified: boolean;
  createdAt: Date;
  tokens: { code: string; current: boolean }[];
  stories: { id: string; code: string; role: StoryAuthorRole; text: string; hidden: boolean; versions: number }[];
  reportsFiled: { createdAt: Date; reason: ReportReasonKey; status: ReportStatus; tokenCode: string }[];
  reportsReceived: { createdAt: Date; reason: ReportReasonKey; status: ReportStatus; tokenCode: string; key: string }[];
};

export async function getAdminUser(id: string): Promise<AdminUser | null> {
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      pseudonym: true,
      pseudonymMasked: true,
      role: true,
      emailVerified: true,
      createdAt: true,
    },
  });
  if (!user) return null;

  const [passages, stories, filed, received] = await Promise.all([
    db.passage.findMany({
      where: { receiver: { userId: id } },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      select: {
        token: {
          select: {
            code: true,
            passages: {
              where: { disputed: false },
              orderBy: [{ date: "desc" }, { createdAt: "desc" }],
              take: 1,
              select: { receiver: { select: { userId: true } } },
            },
          },
        },
      },
    }),
    db.story.findMany({
      where: { author: { userId: id } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        authorRole: true,
        text: true,
        hidden: true,
        passage: { select: { token: { select: { code: true } } } },
        _count: { select: { versions: true } },
      },
    }),
    db.report.findMany({
      where: { reporterUserId: id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { createdAt: true, reason: true, status: true, passage: { select: { token: { select: { code: true } } } } },
    }),
    db.report.findMany({
      where: { subjectHolder: { userId: id } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        createdAt: true,
        reason: true,
        status: true,
        targetType: true,
        targetId: true,
        passage: { select: { token: { select: { code: true } } } },
      },
    }),
  ]);

  const tokens = new Map<string, boolean>();
  for (const p of passages) {
    if (!tokens.has(p.token.code)) tokens.set(p.token.code, p.token.passages[0]?.receiver.userId === id);
  }

  return {
    ...user,
    tokens: [...tokens].map(([code, current]) => ({ code, current })),
    stories: stories.map((s) => ({
      id: s.id,
      code: s.passage.token.code,
      role: s.authorRole,
      text: s.text,
      hidden: s.hidden,
      versions: s._count.versions,
    })),
    reportsFiled: filed.map((r) => ({
      createdAt: r.createdAt,
      reason: r.reason,
      status: r.status,
      tokenCode: r.passage.token.code,
    })),
    reportsReceived: received.map((r) => ({
      createdAt: r.createdAt,
      reason: r.reason,
      status: r.status,
      tokenCode: r.passage.token.code,
      key: `${r.targetType}.${r.targetId}`,
    })),
  };
}

export type DecisionRow = {
  id: string;
  createdAt: Date;
  adminName: string;
  action: ModerationAction;
  tokenCode: string | null;
  subjectName: string | null;
  reportCount: number;
  comment: string | null;
};

export async function listDecisions(page: number, pageSize = 50): Promise<{ rows: DecisionRow[]; hasMore: boolean }> {
  const p = Number.isInteger(page) && page >= 1 ? page : 1;
  const found = await db.moderationDecision.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (p - 1) * pageSize,
    take: pageSize + 1,
    select: {
      id: true,
      createdAt: true,
      action: true,
      tokenCode: true,
      subjectName: true,
      comment: true,
      admin: { select: { pseudonym: true } },
      _count: { select: { reports: true } },
    },
  });
  return {
    hasMore: found.length > pageSize,
    rows: found.slice(0, pageSize).map((d) => ({
      id: d.id,
      createdAt: d.createdAt,
      adminName: d.admin.pseudonym,
      action: d.action,
      tokenCode: d.tokenCode,
      subjectName: d.subjectName,
      reportCount: d._count.reports,
      comment: d.comment,
    })),
  };
}
