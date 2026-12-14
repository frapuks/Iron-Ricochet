import type { Prisma } from "@/generated/prisma/client";
import type { NotificationType } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { displayNameOf, type DisplayName } from "@/lib/display-name";

export const NOTIFICATION_LIST_LIMIT = 50;

/** NEW_PASSAGE, GIVER_VERSION and STORY_HIDDEN point to a passage; REPORT_RESOLVED to the report. */
export type NotificationTarget = "passage" | "report";

export type NewNotification = {
  userId: string;
  type: NotificationType;
  targetType: NotificationTarget;
  targetId: string;
};

/** What the notification centre shows: live data only, never a story text or a masked original name. */
export type NotificationItem = { id: string; read: boolean; createdAt: Date } & (
  | { kind: "newPassage"; code: string; city: string | null }
  | { kind: "giverVersion"; code: string; giverName: DisplayName }
  | { kind: "storyHidden"; code: string }
  | { kind: "reportResolved" }
);

/** One `createMany`; rows with the same user, type and target are written once. Pass `db` outside a transaction. */
export async function createNotifications(
  client: Prisma.TransactionClient,
  rows: NewNotification[],
  now: Date = new Date(),
): Promise<void> {
  const unique = new Map<string, NewNotification>();
  for (const row of rows) unique.set(`${row.userId}|${row.type}|${row.targetId}`, row);
  if (unique.size === 0) return;
  await client.notification.createMany({ data: [...unique.values()].map((row) => ({ ...row, createdAt: now })) });
}

type Row = { id: string; type: NotificationType; targetType: string; targetId: string; read: boolean; createdAt: Date };

/** Loads the targets of the rows in 2 queries; a row whose target is gone is skipped. */
async function toItems(rows: Row[]): Promise<NotificationItem[]> {
  const passageIds = [...new Set(rows.filter((r) => r.targetType === "passage").map((r) => r.targetId))];
  const reportIds = [...new Set(rows.filter((r) => r.targetType === "report").map((r) => r.targetId))];
  const [passages, reports] = await Promise.all([
    passageIds.length === 0
      ? []
      : db.passage.findMany({
          where: { id: { in: passageIds } },
          select: {
            id: true,
            disputed: true,
            locationLabel: true,
            token: { select: { code: true } },
            giver: { select: { pseudonym: true, pseudonymMasked: true } },
          },
        }),
    reportIds.length === 0 ? [] : db.report.findMany({ where: { id: { in: reportIds } }, select: { id: true } }),
  ]);
  const passageById = new Map(passages.map((p) => [p.id, p]));
  const reportIdSet = new Set(reports.map((r) => r.id));

  const items: NotificationItem[] = [];
  for (const row of rows) {
    const base = { id: row.id, read: row.read, createdAt: row.createdAt };
    if (row.type === "REPORT_RESOLVED") {
      if (reportIdSet.has(row.targetId)) items.push({ ...base, kind: "reportResolved" });
      continue;
    }
    const passage = passageById.get(row.targetId);
    if (!passage) continue;
    const code = passage.token.code;
    if (row.type === "NEW_PASSAGE") {
      items.push({ ...base, kind: "newPassage", code, city: passage.disputed ? null : passage.locationLabel });
    } else if (row.type === "GIVER_VERSION") {
      items.push({ ...base, kind: "giverVersion", code, giverName: passage.giver ? displayNameOf(passage.giver) : null });
    } else {
      items.push({ ...base, kind: "storyHidden", code });
    }
  }
  return items;
}

export async function listNotifications(userId: string): Promise<NotificationItem[]> {
  const rows = await db.notification.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: NOTIFICATION_LIST_LIMIT,
  });
  return toItems(rows);
}

/** R16: where opening the notification leads. */
export function notificationHref(item: NotificationItem): string {
  switch (item.kind) {
    case "newPassage":
    case "giverVersion":
      return `/j/${item.code}`;
    case "storyHidden":
      return "/account";
    case "reportResolved":
      return "/notifications";
  }
}

export async function hasUnreadNotifications(userId: string): Promise<boolean> {
  return (await db.notification.findFirst({ where: { userId, read: false }, select: { id: true } })) !== null;
}

/** Marks the user's own row read and returns its link; an unknown or foreign id changes nothing. */
export async function openNotification(userId: string, id: string): Promise<string> {
  const row = await db.notification.findFirst({ where: { id, userId } });
  if (!row) return "/notifications";
  // updateMany: a row purged or cascaded since the read above is not an error.
  await db.notification.updateMany({ where: { id, userId }, data: { read: true } });
  const [item] = await toItems([row]);
  return item ? notificationHref(item) : "/notifications";
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  await db.notification.updateMany({ where: { userId, read: false }, data: { read: true } });
}
