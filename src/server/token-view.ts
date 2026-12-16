import { db } from "@/lib/db";
import { displayNameOf } from "@/lib/display-name";
import { todayInParis } from "@/lib/paris-date";
import { summarize } from "@/lib/token-summary";
import type { Locale } from "@/i18n/config";
import type { PassageView, StoryView, TokenView } from "@/lib/token-view-types";

export type { PassageView, StoryView, TokenSummary, TokenView } from "@/lib/token-view-types";

type Role = "ORIGIN" | "RECEIVER" | "GIVER";

/** Most recent first, the ORIGIN always last. */
export function comparePassages(
  a: { type: string; date: Date; createdAt: Date },
  b: { type: string; date: Date; createdAt: Date },
): number {
  if ((a.type === "ORIGIN") !== (b.type === "ORIGIN")) return a.type === "ORIGIN" ? 1 : -1;
  return b.date.getTime() - a.date.getTime() || b.createdAt.getTime() - a.createdAt.getTime();
}

export async function tokenExists(code: string): Promise<boolean> {
  return (await db.token.count({ where: { code } })) > 0;
}

/** Id of the token with this canonical code, or null. */
export async function findTokenId(code: string): Promise<string | null> {
  return (await db.token.findUnique({ where: { code }, select: { id: true } }))?.id ?? null;
}

/** `code` must already be in canonical form (see normalizeTokenCode). */
export async function getTokenView(code: string): Promise<TokenView | null> {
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
          lat: true,
          lng: true,
          disputed: true,
          giverVersionClosed: true,
          receiver: { select: { pseudonym: true, pseudonymMasked: true } },
          giver: { select: { pseudonym: true, pseudonymMasked: true } },
          // No `text` here: it is loaded below, only for stories that may be shown.
          stories: { select: { id: true, authorRole: true, hidden: true } },
        },
      },
    },
  });
  if (!token) return null;

  const visiblePassageIds = token.passages.filter((p) => !p.disputed).map((p) => p.id);
  const visibleStories =
    visiblePassageIds.length === 0
      ? []
      : await db.story.findMany({
          where: { passageId: { in: visiblePassageIds }, hidden: false },
          select: { id: true, passageId: true, authorRole: true, text: true, language: true, editedAt: true },
        });
  const textByKey = new Map(visibleStories.map((s) => [`${s.passageId}:${s.authorRole}`, s]));

  const storyFor = (
    passage: (typeof token.passages)[number],
    role: Role,
  ): StoryView | null => {
    const story = passage.stories.find((s) => s.authorRole === role);
    if (!story) return null;
    if (passage.disputed || story.hidden) return { hidden: true, id: story.id };
    const visible = textByKey.get(`${passage.id}:${role}`);
    if (!visible) return { hidden: true, id: story.id };
    return {
      hidden: false,
      id: visible.id,
      text: visible.text,
      language: visible.language as Locale,
      editedAt: visible.editedAt ? todayInParis(visible.editedAt) : null,
    };
  };

  const sorted = [...token.passages].sort(comparePassages);

  const passages: PassageView[] = sorted.map((p) => ({
    id: p.id,
    type: p.type,
    date: p.date.toISOString().slice(0, 10), // @db.Date is UTC midnight
    locationLabel: p.locationLabel,
    lat: p.lat,
    lng: p.lng,
    receiverName: displayNameOf(p.receiver),
    giverName: p.giver ? displayNameOf(p.giver) : null,
    disputed: p.disputed,
    giverVersionClosed: p.giverVersionClosed,
    receiverStory: storyFor(p, "RECEIVER"),
    giverStory: storyFor(p, "GIVER"),
    originStory: storyFor(p, "ORIGIN"),
  }));

  return { code, passages, summary: summarize(passages) };
}
