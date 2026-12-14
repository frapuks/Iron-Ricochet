"use client";

import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { z } from "zod";
import { FlowHeader } from "@/components/flow-header";
import { SubmitHint } from "@/components/submit-hint";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { STORY_MAX, storyTextSchema } from "@/lib/story-input";
import { editStoryAction, type StoryEditError } from "./actions";

const schema = z.object({ text: storyTextSchema });
type Values = z.input<typeof schema>;

export function StoryEditForm({
  storyId,
  initialText,
  next,
  meta,
  backLabel,
  hiddenNote,
}: {
  storyId: string;
  initialText: string;
  next: string;
  meta: string;
  backLabel: string;
  hiddenNote: string | null;
}) {
  const t = useTranslations("storyEdit");
  const [serverError, setServerError] = useState<StoryEditError | null>(null);
  const [pending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    control,
    formState: { isValid },
  } = useForm<Values>({ resolver: zodResolver(schema), mode: "onChange", defaultValues: { text: initialText } });
  const length = (useWatch({ control, name: "text" }) ?? "").length;

  const onSubmit = handleSubmit(({ text }) => {
    setServerError(null);
    startTransition(async () => {
      const res = await editStoryAction(storyId, text, next);
      // On success the action redirects, so a returned value is always an error.
      if (res) setServerError(res.error);
    });
  });

  return (
    <>
      <FlowHeader backLabel={backLabel} href={next} />
      <main className="px-5 pt-3 pb-8">
        <form onSubmit={onSubmit} className="flex flex-col gap-[26px]">
          <div className="flex flex-col gap-2">
            <h1 className="font-serif text-[32px] leading-10 font-normal">{t("title")}</h1>
            <p className="font-serif text-sm italic text-ink-muted">{meta}</p>
          </div>
          <div className="flex flex-col gap-2">
            {hiddenNote && <p className="rounded-2xl bg-soft px-4 py-3 text-sm text-ink-muted">{hiddenNote}</p>}
            <Label htmlFor="text" className="sr-only">
              {t("label")}
            </Label>
            <Textarea
              id="text"
              rows={6}
              maxLength={STORY_MAX}
              className="resize-none leading-[26px]"
              {...register("text")}
            />
            <div className="flex justify-end text-[13px] text-ink-muted">
              <span>{length} / {STORY_MAX}</span>
            </div>
          </div>
          <div className="flex flex-col gap-2.5">
            {serverError && (
              <p role="alert" className="text-center text-sm font-semibold text-error">
                {t(`errors.${serverError}`)}
              </p>
            )}
            <Button type="submit" size="lg" disabled={!isValid || pending}>
              {t("submit")}
            </Button>
            <SubmitHint>{isValid ? null : t("hint")}</SubmitHint>
          </div>
        </form>
      </main>
    </>
  );
}
