"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SubmitHint } from "@/components/submit-hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginMissing, signupMissing } from "@/lib/auth-hint";
import { emailSchema, passwordSchema, type LoginInput, type SignupInput } from "@/lib/auth-input";
import { PSEUDONYM_MAX } from "@/lib/story-input";
import { cn } from "@/lib/utils";
import { loginAction, signupAction, type LoginActionError, type SignupActionError } from "./actions";

type Mode = "login" | "signup";
const checkboxClass = "size-[22px] shrink-0 accent-primary";

export function AuthTabs({ initialMode, next }: { initialMode: Mode; next: string }) {
  const t = useTranslations("auth");
  const [mode, setMode] = useState<Mode>(initialMode);

  const tab = (value: Mode, label: string) => (
    <button
      type="button"
      aria-pressed={mode === value}
      onClick={() => setMode(value)}
      className={cn(
        "h-11 rounded-full text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary",
        mode === value ? "bg-white text-primary" : "bg-transparent text-ink-muted",
      )}
    >
      {label}
    </button>
  );

  return (
    <>
      <div role="group" aria-label={t("tabsLabel")} className="grid grid-cols-2 gap-1 rounded-full bg-soft p-1">
        {tab("login", t("tabLogin"))}
        {tab("signup", t("tabSignup"))}
      </div>
      {mode === "login" ? <LoginForm next={next} /> : <SignupForm next={next} onLogin={() => setMode("login")} />}
    </>
  );
}

function LoginForm({ next }: { next: string }) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<LoginActionError | null>(null);
  const [pending, startTransition] = useTransition();

  const missing = loginMissing({ emailOk: emailSchema.safeParse(email).success, passwordOk: password.length > 0 });
  const items = new Intl.ListFormat(locale, { type: "conjunction" }).format(missing.map((m) => t(`loginMissing.${m}`)));

  return (
    <>
      <h1 className="font-serif text-[32px] leading-10 font-normal">{t("loginTitle")}</h1>
      <form
        className="flex flex-col gap-[22px]"
        onSubmit={(e) => {
          e.preventDefault();
          if (missing.length > 0 || pending) return;
          setError(null);
          const input: LoginInput = { email, password };
          startTransition(async () => {
            // On success the action redirects, so a returned value is always an error.
            const res = await loginAction(input, next);
            if (res) setError(res.error);
          });
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="l-email">{t("email")}</Label>
          <Input id="l-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="l-password">{t("password")}</Label>
          <Input
            id="l-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Link href="/login/forgot" className="flex h-11 items-center self-end text-[13px] font-semibold text-primary">
            {t("forgotLink")}
          </Link>
        </div>
        {error && (
          <p role="alert" className="text-center text-sm font-semibold text-error">{t(`serverErrors.${error}`)}</p>
        )}
        <div className="flex flex-col gap-2.5">
          <Button type="submit" size="lg" disabled={missing.length > 0 || pending}>{t("loginSubmit")}</Button>
          <SubmitHint>{missing.length > 0 ? t("loginHint", { items }) : null}</SubmitHint>
        </div>
      </form>
    </>
  );
}

function SignupForm({ next, onLogin }: { next: string; onLogin: () => void }) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const [pseudonym, setPseudonym] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [age, setAge] = useState(false);
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState<SignupActionError | null>(null);
  const [pending, startTransition] = useTransition();

  const missing = signupMissing({
    pseudonymOk: pseudonym.trim().length > 0,
    emailOk: emailSchema.safeParse(email).success,
    passwordOk: passwordSchema.safeParse(password).success,
    ageOk: age,
    termsOk: terms,
  });
  const items = new Intl.ListFormat(locale, { type: "conjunction" }).format(missing.map((m) => t(`signupMissing.${m}`)));

  return (
    <>
      <h1 className="font-serif text-[32px] leading-10 font-normal">{t("signupTitle")}</h1>
      <form
        className="flex flex-col gap-[22px]"
        onSubmit={(e) => {
          e.preventDefault();
          if (missing.length > 0 || pending) return;
          setError(null);
          const input: SignupInput = { pseudonym, email, password, ageConfirmed: true, termsAccepted: true };
          startTransition(async () => {
            const res = await signupAction(input, next);
            if (res) setError(res.error);
          });
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="s-pseudonym">{t("pseudonym")}</Label>
          <Input
            id="s-pseudonym"
            type="text"
            autoComplete="nickname"
            maxLength={PSEUDONYM_MAX}
            value={pseudonym}
            onChange={(e) => setPseudonym(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="s-email">{t("email")}</Label>
          <Input id="s-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="s-password">{t("password")}</Label>
          <Input
            id="s-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input type="checkbox" className={checkboxClass} checked={age} onChange={(e) => setAge(e.target.checked)} />
            <span className="text-sm leading-[21px]">{t("age")}</span>
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input type="checkbox" className={checkboxClass} checked={terms} onChange={(e) => setTerms(e.target.checked)} />
            <span className="text-sm leading-[21px]">
              {t.rich("terms", {
                link: (chunks) => (
                  <Link href="/terms" className="font-semibold text-primary">{chunks}</Link>
                ),
              })}
            </span>
          </label>
        </div>
        {error && (
          <p role="alert" className="text-center text-sm font-semibold text-error">
            {t(`serverErrors.${error === "invalid" ? "signupInvalid" : error}`)}
            {error === "emailTaken" && (
              <>
                {" "}
                <button type="button" onClick={onLogin} className="text-primary underline">{t("tabLoginLink")}</button>
              </>
            )}
          </p>
        )}
        <div className="flex flex-col gap-2.5">
          <Button type="submit" size="lg" disabled={missing.length > 0 || pending}>{t("signupSubmit")}</Button>
          <SubmitHint>{missing.length > 0 ? t("signupHint", { items }) : null}</SubmitHint>
        </div>
      </form>
    </>
  );
}
