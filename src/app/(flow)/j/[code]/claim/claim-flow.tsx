"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { FlowHeader } from "@/components/flow-header";
import { PlacePickerLazy } from "@/components/place-picker/place-picker-lazy";
import { SubmitHint } from "@/components/submit-hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { claimMissingHint } from "@/lib/claim-hint";
import type { PlacePickerState, PlaceValue } from "@/lib/place-picker-state";
import { PSEUDONYM_MAX, STORY_MAX, claimInputSchema, storyTextSchema, type ClaimInput } from "@/lib/story-input";
import { claimAction, type ClaimActionError } from "./actions";

const checkboxClass = "mt-px size-[22px] shrink-0 accent-primary";

export function ClaimFlow({
  code,
  mode,
  today,
  minDate,
  knownPseudonym,
  accountPseudonym,
}: {
  code: string;
  mode: "origin" | "passage";
  today: string;
  minDate: string | null;
  knownPseudonym: string | null;
  /** The logged-in account's pseudonym: the flow starts at step 2 and publishes under it. */
  accountPseudonym: string | null;
}) {
  const t = useTranslations("claim");
  const locale = useLocale();
  const [step, setStep] = useState<1 | 2>(accountPseudonym ? 2 : 1);
  const [wantsAccount, setWantsAccount] = useState(false);
  const [place, setPlace] = useState<PlaceValue | null>(null);
  // The picker unmounts on step 1: its full state is kept here so the point and the city come back intact.
  const [pickerState, setPickerState] = useState<PlacePickerState | null>(null);
  const router = useRouter();
  const [serverError, setServerError] = useState<ClaimActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { isValid, errors },
  } = useForm<ClaimInput>({
    resolver: zodResolver(claimInputSchema),
    mode: "onChange",
    defaultValues: {
      pseudonym: accountPseudonym ?? knownPseudonym ?? "",
      text: "",
      date: today,
      precision: "EXACT",
      lat: 0,
      lng: 0,
      locationLabel: "",
      consent: false,
      // The real box value: the server asks for it only without an account.
      ageConfirmed: false,
    },
  });

  // Move focus to the new step's title so keyboard and screen-reader users follow the change.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    titleRef.current?.focus();
  }, [step]);

  const pseudonym = useWatch({ control, name: "pseudonym" }) ?? "";
  const text = useWatch({ control, name: "text" }) ?? "";
  const date = useWatch({ control, name: "date" }) ?? "";
  const ageConfirmed = useWatch({ control, name: "ageConfirmed" }) === true;
  const origin = mode === "origin";

  const onPlace = (value: PlaceValue | null) => {
    setPlace(value);
    const opts = { shouldValidate: true } as const;
    setValue("precision", value?.precision ?? "EXACT", opts);
    setValue("lat", value?.lat ?? 0, opts);
    setValue("lng", value?.lng ?? 0, opts);
    setValue("locationLabel", value?.locationLabel ?? "", opts);
  };

  const missing = claimMissingHint({
    textOk: storyTextSchema.safeParse(text).success,
    dateOk:
      claimInputSchema.shape.date.safeParse(date).success && date <= today && (minDate === null || date >= minDate),
    placeOk: place !== null,
    // An account confirmed its age at signup: the box is only asked without one.
    ageOk: accountPseudonym !== null || ageConfirmed,
  });
  const canSubmit = isValid && missing.length === 0 && !pending;

  const onSubmit = handleSubmit((data) => {
    setServerError(null);
    startTransition(async () => {
      const res = await claimAction(code, data, { wantsAccount });
      // On success the action redirects, so a returned value is always an error.
      if (res) setServerError(res.error);
      // The session ended meanwhile: reload the page as a visitor, who chooses a pseudonym (the
      // account's one may be the masked label) and then ticks the age box.
      if (res?.error === "ageRequired") {
        setValue("pseudonym", "", { shouldValidate: true });
        setStep(1);
        router.refresh();
      }
    });
  });

  if (step === 1) {
    const hasPseudonym = pseudonym.trim().length > 0;
    return (
      <>
        <FlowHeader code={code} backLabel={t("backToToken")} href={`/j/${code}?scan=1`} />
        <main className="flex flex-col gap-7 px-5 pt-5 pb-8">
          <div className="flex flex-col gap-2.5">
            <h1 ref={titleRef} tabIndex={-1} className="font-serif text-[32px] leading-10 font-normal outline-none">
              {origin ? t("titleOrigin1") : t("titlePassage1")}
            </h1>
            <p className="text-base leading-[25px] text-ink-muted">{t("subtitle1")}</p>
            {serverError === "ageRequired" && (
              <p role="alert" className="text-sm font-semibold text-error">
                {t("serverErrors.ageRequired")}
              </p>
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!hasPseudonym) return;
              setWantsAccount(false);
              setStep(2);
            }}
            className="flex flex-col gap-3 rounded-[28px] border border-card-line bg-white p-[22px] shadow-[0_4px_20px_-2px_rgba(84,62,45,0.06)]"
          >
            <Label htmlFor="pseudonym" className="text-[15px]">
              {t("pseudonymLabel")}
            </Label>
            <Input
              id="pseudonym"
              type="text"
              autoComplete="nickname"
              maxLength={PSEUDONYM_MAX}
              placeholder={t("pseudonymPlaceholder")}
              {...register("pseudonym")}
            />
            <p className="text-[13px] leading-[19px] text-ink-muted">{t("noAccountNote")}</p>
            <Button type="submit" size="lg" disabled={!hasPseudonym}>
              {t("continue")}
            </Button>
            <SubmitHint>{hasPseudonym ? null : t("hintStep1")}</SubmitHint>
          </form>
          <div className="flex items-center gap-3 text-[13px] font-semibold text-ink-muted">
            <span className="h-px flex-1 bg-line" />
            {t("or")}
            <span className="h-px flex-1 bg-line" />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Button asChild variant="soft" size="lg" className="h-[52px] text-[15px] text-ink">
              <Link href={`/login?next=${encodeURIComponent(`/j/${code}/claim?scan=1`)}`}>{t("login")}</Link>
            </Button>
            <Button
              type="button"
              variant="soft"
              size="lg"
              className="h-[52px] text-[15px] text-ink"
              disabled={!hasPseudonym}
              onClick={() => {
                setWantsAccount(true);
                setStep(2);
              }}
            >
              {t("createAccount")}
            </Button>
          </div>
        </main>
      </>
    );
  }

  const textLen = text.length;
  const hintItems = new Intl.ListFormat(locale, { type: "conjunction" }).format(
    missing.map((m) => t(`missing.${m}`)),
  );
  // An empty date is already named in the hint under the button: no field error for it.
  const dateError = date === "" ? undefined : errors.date?.message;

  return (
    <>
      <FlowHeader
        code={code}
        backLabel={t("back")}
        {...(accountPseudonym ? { href: `/j/${code}?scan=1` } : { onBack: () => setStep(1) })}
      />
      <main className="px-5 pt-3 pb-8">
        <form onSubmit={onSubmit} className="flex flex-col gap-[26px]">
          <div className="flex flex-col gap-2">
            <h1 ref={titleRef} tabIndex={-1} className="font-serif text-[32px] leading-10 font-normal outline-none">
              {origin ? t("titleOrigin2") : t("titlePassage2")}
            </h1>
            <p className="text-sm text-ink-muted">
              {t.rich("publishingAs", {
                pseudo: pseudonym.trim(),
                b: (chunks) => <strong className="font-semibold text-ink">{chunks}</strong>,
              })}
              {!accountPseudonym && (
                <>
                  {" · "}
                  <button type="button" onClick={() => setStep(1)} className="font-semibold text-primary">
                    {t("change")}
                  </button>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="text" className="text-[15px]">
              {origin ? t("questionOrigin") : t("questionPassage")}
            </Label>
            <Textarea
              id="text"
              rows={5}
              maxLength={STORY_MAX}
              placeholder={origin ? t("placeholderOrigin") : t("placeholderPassage")}
              className="resize-none leading-[26px]"
              {...register("text")}
            />
            <div className="flex justify-end text-[13px] text-ink-muted">
              <span>{textLen} / {STORY_MAX}</span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="date" className="text-[15px]">
              {t("when")}
            </Label>
            <Input id="date" type="date" min={minDate ?? undefined} max={today} aria-invalid={dateError ? true : undefined} {...register("date")} />
            {dateError && <p className="text-sm text-error">{t(dateError.replace(/^claim\./, ""))}</p>}
          </div>

          <PlacePickerLazy value={place} onChange={onPlace} savedState={pickerState} onStateChange={setPickerState} />

          <div className="flex flex-col gap-3 rounded-3xl border border-line bg-white p-[18px]">
            <label className="flex min-h-11 cursor-pointer items-start gap-3">
              <input type="checkbox" className={checkboxClass} {...register("consent")} />
              <span className="text-sm leading-[21px]">{t("consent")}</span>
            </label>
            {!accountPseudonym && (
              <label className="flex min-h-11 cursor-pointer items-start gap-3">
                <input type="checkbox" className={checkboxClass} {...register("ageConfirmed")} />
                <span className="text-sm leading-[21px]">{t("age")}</span>
              </label>
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            {serverError && (
              <p role="alert" className="text-center text-sm font-semibold text-error">
                {t(`serverErrors.${serverError}`)}
              </p>
            )}
            <Button type="submit" size="lg" disabled={!canSubmit}>
              {t("submit")}
            </Button>
            <SubmitHint>{missing.length > 0 ? t("hint", { items: hintItems }) : null}</SubmitHint>
          </div>
        </form>
      </main>
    </>
  );
}
