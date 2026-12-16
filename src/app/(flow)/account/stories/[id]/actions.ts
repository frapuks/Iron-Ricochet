"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { safeNext } from "@/lib/safe-next";
import { storyTextSchema } from "@/lib/story-input";
import { getCurrentUser } from "@/server/current-user";
import { deleteStory, editStory } from "@/server/stories";

export type StoryEditError = "invalid" | "notFound" | "notAuthor";

export async function editStoryAction(
  storyId: string,
  text: string,
  next: string,
): Promise<{ error: StoryEditError }> {
  if (typeof storyId !== "string") return { error: "notFound" };
  const parsed = storyTextSchema.safeParse(text);
  if (!parsed.success) return { error: "invalid" };
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/account/stories/${storyId}`)}`);

  const result = await editStory(storyId, user.id, parsed.data);
  if (!result.ok) return { error: result.reason };
  revalidatePath("/account");
  redirect(safeNext(next, `/j/${result.code}`));
}

export async function deleteStoryAction(storyId: string): Promise<{ ok: boolean }> {
  if (typeof storyId !== "string") return { ok: false };
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const result = await deleteStory(storyId, user.id);
  if (result.ok) revalidatePath("/j/[code]", "page");
  return { ok: result.ok };
}
