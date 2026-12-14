"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { SubmitHint } from "@/components/submit-hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { claimInputSchema } from "@/lib/story-input";
import { resendVerificationAction, updatePseudonymAction } from "./actions";

const rowClass = "flex min-h-11 items-center justify-between gap-3";
const smallButton = "h-10 bg-soft px-3.5 text-[13px] text-ink";

export function ProfileSection({
  pseudonym,
  masked = false,
  maskedEmail,
  emailVerified,
  passwordChanged,
}: {
  pseudonym: string;
  /** The pseudonym was hidden by moderation: the field starts empty. */
  masked?: boolean;
  maskedEmail: string;
  emailVerified: boolean;
  passwordChanged: boolean;
}) {
  const t = useTranslations("account");
  const [saved, setSaved] = useState(pseudonym);
  const [value, setValue] = useState(pseudonym);
  const [status, setStatus] = useState<"saved" | "failed" | "samePseudonym" | null>(null);
  const [resent, setResent] = useState(false);
  const [pending, startTransition] = useTransition();
  const [resending, startResend] = useTransition();
  const valid = claimInputSchema.shape.pseudonym.safeParse(value).success;
  const changed = value.trim() !== saved;
  const showBanner = masked && saved === "";

  return (
    <section className="flex flex-col gap-3.5 rounded-[28px] border border-card-line bg-white p-[22px] shadow-[0_4px_20px_-2px_rgba(84,62,45,0.06)]">
      <h2 className="font-serif text-[22px] font-normal">{t("profile")}</h2>
      {showBanner && (
        <p role="status" className="rounded-2xl bg-soft px-3.5 py-3 text-sm">{t("pseudonymMasked")}</p>
      )}
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid || !changed || pending) return;
          setStatus(null);
          startTransition(async () => {
            const res = await updatePseudonymAction(value);
            if ("ok" in res) {
              setSaved(value.trim());
              setValue(value.trim());
              setStatus("saved");
            } else {
              setStatus(res.error === "samePseudonym" ? "samePseudonym" : "failed");
            }
          });
        }}
      >
        <Label htmlFor="pseudonym">{t("pseudonym")}</Label>
        <Input
          id="pseudonym"
          value={value}
          autoComplete="nickname"
          onChange={(e) => {
            setValue(e.target.value);
            setStatus(null);
          }}
        />
        {changed && (
          <>
            <Button type="submit" size="sm" disabled={!valid || pending} className="self-start">
              {t("save")}
            </Button>
            <SubmitHint>{valid ? null : t("pseudonymHint")}</SubmitHint>
          </>
        )}
        {status === "saved" && <p role="status" className="text-sm font-semibold text-secondary">{t("pseudonymSaved")}</p>}
        {(status === "failed" || status === "samePseudonym") && (
          <p role="alert" className="text-sm font-semibold text-error">
            {t(status === "samePseudonym" ? "errors.samePseudonym" : "errors.invalid")}
          </p>
        )}
      </form>

      <div className={rowClass}>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-sm font-semibold">{t("email")}</span>
          <span className="truncate text-[15px] text-ink-muted">{maskedEmail}</span>
          {!emailVerified && (
            <span className="flex flex-wrap items-center gap-x-2 text-[13px] text-ink-muted">
              {t("emailUnverified")}
              {resent ? (
                <span role="status" className="font-semibold text-secondary">{t("resent")}</span>
              ) : (
                <button
                  type="button"
                  disabled={resending}
                  onClick={() =>
                    startResend(async () => {
                      await resendVerificationAction();
                      setResent(true);
                    })
                  }
                  className="font-semibold text-primary underline disabled:opacity-60"
                >
                  {t("resend")}
                </button>
              )}
            </span>
          )}
        </div>
        <Button asChild variant="soft" className={smallButton}>
          <Link href="/account/email">{t("change")}</Link>
        </Button>
      </div>

      <div className={rowClass}>
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold">{t("password")}</span>
          {passwordChanged && <span role="status" className="text-[13px] font-semibold text-secondary">{t("passwordChanged")}</span>}
        </div>
        <Button asChild variant="soft" className={smallButton}>
          <Link href="/account/password">{t("change")}</Link>
        </Button>
      </div>

      <div className={rowClass}>
        <span className="text-sm font-semibold">{t("language")}</span>
        <LanguageSwitcher variant="full" />
      </div>
    </section>
  );
}
