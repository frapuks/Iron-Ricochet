"use server";

import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { storyTextSchema } from "@/lib/story-input";
import { isBusyError } from "@/server/busy-error";
import { addGiverStory } from "@/server/claim";
import { notifyInBackground, planGiverVersion } from "@/server/notification-fanout";
import { getViewerIdentity } from "@/server/viewer-identity";

export type VersionActionError = "invalid" | "busy" | "notFound" | "notGiver" | "alreadyExists" | "disputed" | "closed";

export async function addVersionAction(passageId: string, text: string): Promise<{ error: VersionActionError }> {
  if (typeof passageId !== "string") return { error: "notFound" };
  const parsed = storyTextSchema.safeParse(text);
  if (!parsed.success) return { error: "invalid" };

  // The giver is recognised by the browser key or the account; neither means not the giver.
  const identity = await getViewerIdentity();
  if (!identity.keyHash && !identity.user) return { error: "notGiver" };
  const locale = (await getLocale()) === "en" ? "en" : "fr";

  let result;
  try {
    result = await addGiverStory(passageId, parsed.data, identity, locale);
  } catch (e) {
    if (isBusyError(e)) return { error: "busy" };
    throw e;
  }
  if (result.ok) {
    notifyInBackground(() => planGiverVersion(passageId));
    redirect(`/j/${result.code}`);
  }
  return { error: result.reason };
}
