"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { deleteStoryAction } from "@/app/(flow)/account/stories/[id]/actions";

export type StoryCard = { id: string; meta: string; text: string; hidden: boolean };

const textButton = "h-11 rounded-full px-2.5 text-[13px] font-semibold";

function StoryItem({ story }: { story: StoryCard }) {
  const t = useTranslations("account");
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <article className="flex flex-col gap-1.5 rounded-[20px] border border-card-line bg-white px-4 pt-3.5 pb-1.5">
      <span className="font-serif text-sm italic text-ink-muted">{story.meta}</span>
      <p className="text-[15px] leading-[23px]">
        {story.hidden ? t("storyHidden") : `« ${story.text} »`}
      </p>
      {confirming ? (
        <div className="flex flex-wrap items-center justify-end gap-1 pb-1">
          <span className="mr-auto text-sm font-semibold">{t("deleteConfirm")}</span>
          <button type="button" className={`${textButton} text-ink`} onClick={() => setConfirming(false)} disabled={pending}>
            {t("cancel")}
          </button>
          <button
            type="button"
            className={`${textButton} text-primary`}
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const res = await deleteStoryAction(story.id);
                if (res.ok) router.refresh();
                else setFailed(true);
              })
            }
          >
            {t("deleteYes")}
          </button>
        </div>
      ) : (
        <div className="flex justify-end gap-1">
          <Link
            href={`/account/stories/${story.id}?next=/account`}
            className={`${textButton} inline-flex items-center text-ink`}
          >
            {t("edit")}
          </Link>
          <button type="button" className={`${textButton} text-primary`} onClick={() => setConfirming(true)}>
            {t("delete")}
          </button>
        </div>
      )}
      {failed && <p role="alert" className="pb-2 text-sm font-semibold text-error">{t("deleteFailed")}</p>}
    </article>
  );
}

export function StoriesSection({ stories }: { stories: StoryCard[] }) {
  const t = useTranslations("account");
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="mb-1 font-serif text-[22px] font-normal">{t("stories")}</h2>
      {stories.length === 0 ? (
        <p className="text-[15px] text-ink-muted">{t("noStories")}</p>
      ) : (
        stories.map((s) => <StoryItem key={s.id} story={s} />)
      )}
    </section>
  );
}
