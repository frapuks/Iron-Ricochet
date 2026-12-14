import { db } from "@/lib/db";
import { displayNameOf } from "@/lib/display-name";
import { parisMonth, todayInParis } from "@/lib/paris-date";
import type { Locale } from "@/i18n/config";
import type { MonthPassage, MonthStory, TokenOfTheMonthView } from "@/lib/month-view-types";
import { getTokenOfTheMonthId } from "./token-of-the-month";
import { comparePassages } from "./token-view";

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Public view of the token of the current Paris month, or null when none was drawn.
 * Only stories of consented, undisputed, visible passages are loaded (R7); the view
 * carries no token code (R8).
 */
export async function getTokenOfTheMonthView(now: Date): Promise<TokenOfTheMonthView | null> {
  const month = parisMonth(now);
  const tokenId = await getTokenOfTheMonthId(now);
  if (!tokenId) return null;

  const passages = await db.passage.findMany({
    where: { tokenId },
    select: {
      id: true,
      type: true,
      date: true,
      createdAt: true,
      locationLabel: true,
      lat: true,
      lng: true,
      disputed: true,
      tokenOfTheMonthConsent: true,
      receiver: { select: { pseudonym: true, pseudonymMasked: true } },
      // No `text` here: it is loaded below, only for the stories that are shared.
      stories: { select: { id: true, authorRole: true, hidden: true } },
    },
  });
  if (passages.length === 0) return null;

  const sorted = [...passages].sort(comparePassages);

  // Shared = consent, not disputed, and a visible story by the origin (origin passage) or the receiver.
  const sharedStoryOf = (p: (typeof passages)[number]) => {
    if (!p.tokenOfTheMonthConsent || p.disputed) return null;
    const role = p.type === "ORIGIN" ? ("ORIGIN" as const) : ("RECEIVER" as const);
    const story = p.stories.find((s) => s.authorRole === role && !s.hidden);
    return story ? { role, storyId: story.id } : null;
  };

  const sharedIds = sorted.flatMap((p) => sharedStoryOf(p)?.storyId ?? []);
  const texts =
    sharedIds.length === 0
      ? []
      : await db.story.findMany({
          where: { id: { in: sharedIds }, hidden: false },
          select: { id: true, text: true, language: true, editedAt: true },
        });
  const storyById = new Map<string, MonthStory>(
    texts.map((s) => [
      s.id,
      {
        id: s.id,
        text: s.text,
        language: s.language as Locale,
        editedAt: s.editedAt ? todayInParis(s.editedAt) : null,
      },
    ]),
  );

  const view: MonthPassage[] = sorted.map((p) => {
    const found = sharedStoryOf(p);
    const story = found ? storyById.get(found.storyId) : undefined;
    return {
      id: p.id,
      type: p.type,
      date: p.date.toISOString().slice(0, 10), // @db.Date is UTC midnight
      city: p.locationLabel,
      disputed: p.disputed,
      shared: found && story ? { name: displayNameOf(p.receiver), role: found.role, story } : null,
    };
  });

  const latest = sorted[0];
  const oldest = sorted.find((p) => p.type === "ORIGIN") ?? sorted[sorted.length - 1];
  return {
    month,
    passages: view,
    points: [...sorted].reverse().map((p) => ({ lat: round2(p.lat), lng: round2(p.lng), label: p.locationLabel })),
    goodDeeds: sorted.filter((p) => p.type !== "ORIGIN").length,
    cities: new Set(sorted.map((p) => p.locationLabel)).size,
    startCity: oldest.locationLabel,
    currentCity: latest.locationLabel,
  };
}
