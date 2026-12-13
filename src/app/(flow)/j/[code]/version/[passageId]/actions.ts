"use server";

import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { storyTextSchema } from "@/lib/story-input";
import { isBusyError } from "@/server/busy-error";
import { addGiverStory } from "@/server/claim";
import { getBrowserKeyHash } from "@/server/holder-session";

export type VersionActionError = "invalid" | "busy" | "notFound" | "notGiver" | "alreadyExists" | "disputed";

export async function addVersionAction(passageId: string, text: string): Promise<{ error: VersionActionError }> {
  if (typeof passageId !== "string") return { error: "notFound" };
  const parsed = storyTextSchema.safeParse(text);
  if (!parsed.success) return { error: "invalid" };

  // The giver already has a browser key; none means this browser is not the giver.
  const keyHash = await getBrowserKeyHash();
  if (!keyHash) return { error: "notGiver" };
  const locale = (await getLocale()) === "en" ? "en" : "fr";

  let result;
  try {
    result = await addGiverStory(passageId, parsed.data, keyHash, locale);
  } catch (e) {
    if (isBusyError(e)) return { error: "busy" };
    throw e;
  }
  if (result.ok) redirect(`/j/${result.code}`);
  return { error: result.reason };
}
