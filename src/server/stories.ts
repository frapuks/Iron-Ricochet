import { db } from "@/lib/db";

export type StoryRole = "ORIGIN" | "RECEIVER" | "GIVER";
type Failure = { ok: false; reason: "notFound" | "notAuthor" };

export type MyStory = {
  id: string;
  code: string;
  /** YYYY-MM-DD */
  date: string;
  locationLabel: string;
  role: StoryRole;
  text: string;
  hidden: boolean;
  editedAt: Date | null;
};

const passageSelect = { date: true, locationLabel: true, token: { select: { code: true } } } as const;

/** Saves a new text for the account's own story, keeping the previous text as a version. `hidden` is never touched. */
export async function editStory(
  storyId: string,
  userId: string,
  text: string,
  now: Date = new Date(),
): Promise<{ ok: true; code: string } | Failure> {
  const newText = text.trim();
  return db.$transaction(async (tx) => {
    // Serialize concurrent edits of the same story so no version is lost.
    await tx.$queryRaw`SELECT id FROM stories WHERE id = ${storyId} FOR UPDATE`;
    const story = await tx.story.findUnique({
      where: { id: storyId },
      select: {
        text: true,
        author: { select: { userId: true } },
        passage: { select: { token: { select: { code: true } } } },
      },
    });
    if (!story) return { ok: false, reason: "notFound" } as const;
    if (story.author.userId !== userId) return { ok: false, reason: "notAuthor" } as const;
    const code = story.passage.token.code;
    if (story.text === newText) return { ok: true, code } as const;
    await tx.storyVersion.create({ data: { storyId, text: story.text, photoUrls: [], createdAt: now } });
    await tx.story.update({ where: { id: storyId }, data: { text: newText, editedAt: now } });
    return { ok: true, code } as const;
  });
}

/** Deletes the account's own story; its versions and photos go with it (cascade). */
export async function deleteStory(storyId: string, userId: string): Promise<{ ok: true } | Failure> {
  const story = await db.story.findUnique({
    where: { id: storyId },
    select: { author: { select: { userId: true } } },
  });
  if (!story) return { ok: false, reason: "notFound" };
  if (story.author.userId !== userId) return { ok: false, reason: "notAuthor" };
  await db.story.delete({ where: { id: storyId } });
  return { ok: true };
}

export async function getEditableStory(
  storyId: string,
  userId: string,
): Promise<{ id: string; text: string; code: string; date: string; locationLabel: string; hidden: boolean } | null> {
  const story = await db.story.findFirst({
    where: { id: storyId, author: { userId } },
    select: { id: true, text: true, hidden: true, passage: { select: passageSelect } },
  });
  if (!story) return null;
  return {
    id: story.id,
    text: story.text,
    code: story.passage.token.code,
    date: story.passage.date.toISOString().slice(0, 10),
    locationLabel: story.passage.locationLabel,
    hidden: story.hidden,
  };
}

/** The account's stories, newest passage first. */
export async function listMyStories(userId: string): Promise<MyStory[]> {
  const stories = await db.story.findMany({
    where: { author: { userId } },
    orderBy: [{ passage: { date: "desc" } }, { createdAt: "desc" }],
    select: {
      id: true,
      authorRole: true,
      text: true,
      hidden: true,
      editedAt: true,
      passage: { select: passageSelect },
    },
  });
  return stories.map((s) => ({
    id: s.id,
    code: s.passage.token.code,
    date: s.passage.date.toISOString().slice(0, 10),
    locationLabel: s.passage.locationLabel,
    role: s.authorRole,
    text: s.text,
    hidden: s.hidden,
    editedAt: s.editedAt,
  }));
}
