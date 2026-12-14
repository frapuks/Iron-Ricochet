"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SubmitHint } from "@/components/submit-hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signupMissing } from "@/lib/auth-hint";
import { emailSchema, passwordSchema } from "@/lib/auth-input";
import { thanksSignupAction, type ThanksSignupError } from "./actions";

export function AccountBlock({ code, focusEmail }: { code: string; focusEmail: boolean }) {
  const t = useTranslations("thanks.account");
  const ta = useTranslations("auth");
  const locale = useLocale();
  const sectionRef = useRef<HTMLElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState<ThanksSignupError | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!focusEmail) return;
    sectionRef.current?.scrollIntoView?.({ block: "center" });
    emailRef.current?.focus({ preventScroll: true });
  }, [focusEmail]);

  // The pseudonym and the age come from the claim just made.
  const missing = signupMissing({
    pseudonymOk: true,
    emailOk: emailSchema.safeParse(email).success,
    passwordOk: passwordSchema.safeParse(password).success,
    ageOk: true,
    termsOk: terms,
  });
  const items = new Intl.ListFormat(locale, { type: "conjunction" }).format(
    missing.map((m) => ta(`signupMissing.${m}`)),
  );

  return (
    <section ref={sectionRef} className="flex flex-col gap-3.5 rounded-[28px] bg-soft p-6">
      <h2 className="font-serif text-[22px] leading-[30px] font-normal">{t("title")}</h2>
      <p className="-mt-1.5 text-sm leading-[21px] text-ink-muted">{t("intro")}</p>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (missing.length > 0 || pending) return;
          setError(null);
          startTransition(async () => {
            // On success the action redirects, so a returned value is always an error.
            const res = await thanksSignupAction(code, { email, password, termsAccepted: true });
            if (res) setError(res.error);
          });
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="t-email">{ta("email")}</Label>
          <Input
            id="t-email"
            ref={emailRef}
            type="email"
            autoComplete="email"
            placeholder={t("emailPlaceholder")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="t-password">{ta("password")}</Label>
          <Input
            id="t-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className="mt-px size-[22px] shrink-0 accent-primary"
            checked={terms}
            onChange={(e) => setTerms(e.target.checked)}
          />
          <span className="text-sm leading-[21px]">
            {t.rich("terms", {
              link: (chunks) => (
                <Link href="/terms" className="font-semibold text-primary">{chunks}</Link>
              ),
            })}
          </span>
        </label>
        {error && (
          <p role="alert" className="text-center text-sm font-semibold text-error">
            {error === "notHolder" ? t("notHolder") : ta(`serverErrors.${error === "invalid" ? "signupInvalid" : error}`)}
            {error === "emailTaken" && (
              <>
                {" "}
                {/* After the login, postAuthRedirect offers to attach this passage. */}
                <Link href={`/login?next=${encodeURIComponent(`/j/${code}`)}`} className="text-primary underline">
                  {ta("tabLoginLink")}
                </Link>
              </>
            )}
          </p>
        )}
        <div className="flex flex-col gap-2.5">
          <Button type="submit" size="lg" disabled={missing.length > 0 || pending}>
            {ta("signupSubmit")}
          </Button>
          <SubmitHint>{missing.length > 0 ? ta("signupHint", { items }) : null}</SubmitHint>
        </div>
      </form>
      <Link href={`/j/${code}`} className="flex min-h-11 items-center self-center text-sm font-semibold text-ink-muted">
        {t("later")}
      </Link>
    </section>
  );
}
