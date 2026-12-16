"use client";

import { useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { reportAction, type ReportActionError } from "@/app/(main)/j/[code]/report-actions";
import { SubmitHint } from "@/components/submit-hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  EXPLANATION_MAX,
  REPORT_REASONS,
  reportInputSchema,
  reportMissing,
  type ReportReasonKey,
} from "@/lib/report-input";

type Done = { hidden: boolean };

function Sheet({
  storyId,
  authorRole,
  loggedIn,
  onClose,
  onDone,
  done,
}: {
  storyId: string;
  authorRole: "ORIGIN" | "RECEIVER" | "GIVER";
  loggedIn: boolean;
  onClose: () => void;
  onDone: (d: Done) => void;
  done: Done | null;
}) {
  const t = useTranslations("report");
  const locale = useLocale();
  const [reason, setReason] = useState<ReportReasonKey | null>(null);
  const [explanation, setExplanation] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<ReportActionError | null>(null);
  const [pending, startTransition] = useTransition();

  const reasons = REPORT_REASONS.filter((r) => !(r === "ABUSIVE_CLAIM" && authorRole === "GIVER"));
  const payload = { storyId, reason: reason ?? undefined, explanation, ...(loggedIn ? {} : { email }) };
  const parsed = reportInputSchema.safeParse(payload);
  const missing = reportMissing({
    reasonOk: reason !== null,
    explanationOk: reportInputSchema.shape.explanation.safeParse(explanation).success,
    emailOk: reportInputSchema.shape.email.safeParse(email).success && email.trim() !== "",
    needsEmail: !loggedIn,
  });
  const items = new Intl.ListFormat(locale, { type: "conjunction" }).format(missing.map((m) => t(`missing.${m}`)));
  const complete = missing.length === 0 && parsed.success;

  const submit = () => {
    if (!complete || pending) return;
    setError(null);
    startTransition(async () => {
      try {
        const res = await reportAction({
          storyId,
          reason: reason!,
          explanation,
          ...(loggedIn ? {} : { email }),
        });
        if ("error" in res) setError(res.error);
        else onDone({ hidden: res.hidden });
      } catch {
        // Network failure or server error: the sheet stays usable.
        setError("failed");
      }
    });
  };

  const shown = error === "limit" || error === "already" || error === "notFound" || error === "busy" ? error : "other";
  const errorText = error ? t(`errors.${shown}`) : null;

  return (
    <div className="flex flex-col gap-[18px] rounded-t-[32px] bg-background px-5 pt-3 pb-7">
      <span aria-hidden="true" className="h-[5px] w-11 self-center rounded-full bg-line" />
      <div className="flex items-center justify-between">
        <h1 id="report-title" className="font-serif text-[28px] font-normal">
          {t("title")}
        </h1>
        <button
          type="button"
          aria-label={t("close")}
          onClick={onClose}
          className="flex size-11 cursor-pointer items-center justify-center rounded-full border-0 bg-soft"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="stroke-ink">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      {done ? (
        <div className="flex flex-col gap-4">
          <p className="text-base">{t("thanks")}</p>
          {done.hidden && <p className="text-base">{t("thanksHidden")}</p>}
          <Button size="lg" className="w-full" onClick={onClose}>
            {t("close")}
          </Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-[18px]"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 p-0 text-[15px] font-semibold">{t("why")}</legend>
            {reasons.map((r) => (
              <label
                key={r}
                className={`flex min-h-[52px] cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] px-3.5 py-2 ${
                  reason === r ? "border-primary bg-peach" : "border-field bg-white"
                }`}
              >
                <input
                  type="radio"
                  name="reason"
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="size-5 shrink-0 accent-primary"
                />
                <span className="text-[15px]">{t(`reasons.${r}`)}</span>
              </label>
            ))}
          </fieldset>
          <div className="flex flex-col gap-2">
            <label htmlFor={`report-explanation-${storyId}`} className="text-[15px] font-semibold">
              {t("explanation")}
            </label>
            <Textarea
              id={`report-explanation-${storyId}`}
              rows={3}
              maxLength={EXPLANATION_MAX}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              className="min-h-0 resize-none"
            />
          </div>
          {!loggedIn && (
            <div className="flex flex-col gap-2">
              <label htmlFor={`report-email-${storyId}`} className="text-[15px] font-semibold">
                {t("email")}
              </label>
              <Input
                id={`report-email-${storyId}`}
                type="email"
                autoComplete="email"
                placeholder={t("emailPlaceholder")}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          )}
          {errorText && (
            <p role="alert" className="text-sm font-semibold text-error">
              {errorText}
            </p>
          )}
          <div className="flex flex-col gap-2.5">
            <Button type="submit" size="lg" className="w-full" disabled={!complete || pending}>
              {pending ? t("sending") : t("send")}
            </Button>
            <SubmitHint>{missing.length > 0 ? t("hint", { items }) : null}</SubmitHint>
          </div>
        </form>
      )}
    </div>
  );
}

export function ReportButton({
  storyId,
  authorRole,
  loggedIn,
  tone = "default",
}: {
  storyId: string;
  authorRole: "ORIGIN" | "RECEIVER" | "GIVER";
  loggedIn: boolean;
  tone?: "default" | "origin";
}) {
  const t = useTranslations("report");
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  // A click that starts in the sheet and ends on the backdrop (selecting text) must not close it.
  const pressedOnBackdrop = useRef(false);
  // Read by a submit that ends after the sheet was closed.
  const isOpen = useRef(false);
  const [opened, setOpened] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const color = tone === "origin" ? "var(--color-sage-ink)" : "var(--color-ink-muted)";

  const open = () => {
    isOpen.current = true;
    setDone(null);
    setOpened(true);
    // The dialog is mounted on the next render; showModal needs the element.
    queueMicrotask(() => ref.current?.showModal());
  };

  return (
    <>
      <button
        type="button"
        onClick={open}
        className="flex h-11 cursor-pointer items-center gap-1.5 border-0 bg-transparent text-[13px] font-medium"
        style={{ color }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{ stroke: color }} strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M5 21V4h11l-2 4 2 4H5" />
        </svg>
        {t("open")}
      </button>
      {opened && (
        <dialog
          ref={ref}
          aria-labelledby="report-title"
          onClose={() => {
            isOpen.current = false;
            setOpened(false);
            if (done) {
              setDone(null);
              router.refresh();
            }
          }}
          onPointerDown={(e) => {
            pressedOnBackdrop.current = e.target === ref.current;
          }}
          onClick={(e) => {
            if (e.target === ref.current && pressedOnBackdrop.current) ref.current?.close();
          }}
          className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto bg-transparent p-0 backdrop:bg-ink-soft/70"
        >
          <Sheet
            storyId={storyId}
            authorRole={authorRole}
            loggedIn={loggedIn}
            done={done}
            onDone={(d) => {
              // Sent after the sheet was closed: show the page as it is now (the story may be hidden).
              if (isOpen.current) setDone(d);
              else router.refresh();
            }}
            onClose={() => ref.current?.close()}
          />
        </dialog>
      )}
    </>
  );
}
