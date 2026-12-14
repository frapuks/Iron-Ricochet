import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { safeNext } from "@/lib/safe-next";
import { getCurrentUser } from "@/server/current-user";
import { getEditableStory } from "@/server/stories";
import { StoryEditForm } from "./story-edit-form";

export const metadata: Metadata = { robots: { index: false } };

export default async function EditStoryPage({
  params,
  searchParams,
}: PageProps<"/account/stories/[id]">) {
  const { id } = await params;
  const { next: rawNext } = await searchParams;
  const user = await getCurrentUser();
  if (!user) {
    const self = `/account/stories/${id}${typeof rawNext === "string" ? `?next=${encodeURIComponent(rawNext)}` : ""}`;
    redirect(`/login?next=${encodeURIComponent(self)}`);
  }
  const story = await getEditableStory(id, user.id);
  if (!story) notFound();

  const t = await getTranslations("storyEdit");
  const format = await getFormatter();
  const next = safeNext(rawNext, "/account");
  const date = format.dateTime(new Date(`${story.date}T00:00:00Z`), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return (
    <StoryEditForm
      storyId={story.id}
      initialText={story.text}
      next={next}
      meta={`${date} · ${story.locationLabel} · ${story.code}`}
      backLabel={t("back")}
      hiddenNote={story.hidden ? t("hiddenNote") : null}
    />
  );
}
