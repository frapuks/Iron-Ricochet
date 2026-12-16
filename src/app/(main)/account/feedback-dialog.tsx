"use client";

import { useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { SubmitHint } from "@/components/submit-hint";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FEEDBACK_KINDS, FEEDBACK_MAX, type FeedbackKind } from "@/lib/feedback-input";
import { sendFeedbackAction } from "./actions";

/** « Écris-nous »: a button that opens, from the bottom of the screen, the form emailed to the contact address. */
/** `verified`: replies go to the account address, so it must be confirmed before sending. */
export function FeedbackButton({ verified, className }: { verified: boolean; className?: string }) {
  const t = useTranslations("account.feedback");
  const ref = useRef<HTMLDialogElement>(null);
  // A click that starts in the sheet and ends on the backdrop (selecting text) must not close it.
  const pressedOnBackdrop = useRef(false);
  const [opened, setOpened] = useState(false);

  const open = () => {
    setOpened(true);
    // The dialog is mounted on the next render; showModal needs the element.
    queueMicrotask(() => ref.current?.showModal());
  };

  return (
    <>
      <Button type="button" variant="soft" size="md" className={className} onClick={open}>
        {t("title")}
      </Button>
      {opened && (
        <dialog
          ref={ref}
          aria-labelledby="feedback-title"
          // Unmounted on close: the next opening starts from an empty form.
          onClose={() => setOpened(false)}
          onPointerDown={(e) => {
            pressedOnBackdrop.current = e.target === ref.current;
          }}
          onClick={(e) => {
            if (e.target === ref.current && pressedOnBackdrop.current) ref.current?.close();
          }}
          className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto bg-transparent p-0 backdrop:bg-ink-soft/70"
        >
          <FeedbackSheet verified={verified} onClose={() => ref.current?.close()} />
        </dialog>
      )}
    </>
  );
}

function FeedbackSheet({ verified, onClose }: { verified: boolean; onClose: () => void }) {
  const t = useTranslations("account.feedback");
  const [kind, setKind] = useState<FeedbackKind | null>(null);
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"sent" | "unverified" | "throttled" | "failed" | null>(null);
  const [pending, startTransition] = useTransition();
  const hasMessage = message.trim().length > 0;
  const missing = !verified ? "unverified" : !kind && !hasMessage ? "both" : !kind ? "kind" : !hasMessage ? "message" : null;

  return (
    <div className="mx-auto flex max-w-[480px] flex-col gap-[18px] rounded-t-[32px] bg-background px-5 pt-3 pb-7">
      <span aria-hidden="true" className="h-[5px] w-11 self-center rounded-full bg-line" />
      <div className="flex items-center justify-between">
        <h2 id="feedback-title" className="font-serif text-[28px] font-normal">
          {t("title")}
        </h2>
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
      {status === "sent" ? (
        <div className="flex flex-col gap-4">
          <p role="status" className="text-base">
            {t("sent")}
          </p>
          <Button size="lg" className="w-full" onClick={onClose}>
            {t("close")}
          </Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-[18px]"
          onSubmit={(e) => {
            e.preventDefault();
            if (!kind || missing || pending) return;
            setStatus(null);
            startTransition(async () => {
              try {
                const res = await sendFeedbackAction({ kind, message });
                setStatus("ok" in res ? "sent" : res.error === "throttled" || res.error === "unverified" ? res.error : "failed");
              } catch {
                // Network failure or server error: the message stays, ready to be sent again.
                setStatus("failed");
              }
            });
          }}
        >
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 p-0 text-[15px] font-semibold">{t("kindLegend")}</legend>
            <div className="flex gap-2">
              {FEEDBACK_KINDS.map((k) => (
                <label
                  key={k}
                  className={`flex h-11 flex-auto cursor-pointer items-center justify-center rounded-full border-[1.5px] px-3 text-sm font-semibold whitespace-nowrap has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary ${
                    kind === k ? "border-primary bg-peach text-primary" : "border-field bg-white text-ink"
                  }`}
                >
                  <input
                    type="radio"
                    name="feedback-kind"
                    value={k}
                    checked={kind === k}
                    onChange={() => {
                      setKind(k);
                      setStatus(null);
                    }}
                    className="sr-only"
                  />
                  {t(`kinds.${k}`)}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-col gap-2">
            <label htmlFor="feedback-message" className="text-[15px] font-semibold">
              {t("message")}
            </label>
            <Textarea
              id="feedback-message"
              value={message}
              maxLength={FEEDBACK_MAX}
              onChange={(e) => {
                setMessage(e.target.value);
                setStatus(null);
              }}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Button type="submit" size="lg" className="w-full" disabled={missing !== null || pending}>
              {t("send")}
            </Button>
            {status ? (
              <p role="alert" className="text-center text-sm font-semibold text-error">
                {t(`errors.${status}`)}
              </p>
            ) : (
              <SubmitHint>{missing ? t(`missing.${missing}`) : null}</SubmitHint>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
