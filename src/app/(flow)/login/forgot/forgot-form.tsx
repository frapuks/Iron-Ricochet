"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { SubmitHint } from "@/components/submit-hint";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { emailSchema } from "@/lib/auth-input";
import { cn } from "@/lib/utils";
import { forgotAction } from "./actions";

export function ForgotForm() {
  const t = useTranslations("auth");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const emailOk = emailSchema.safeParse(email).success;

  if (sent) {
    return (
      <>
        <h1 className="font-serif text-[32px] leading-10 font-normal">{t("forgotTitle")}</h1>
        <div className="flex gap-3 rounded-[20px] bg-[#EDF3F0] p-4">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#396850" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="shrink-0">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="M3 7l9 6 9-6" />
          </svg>
          <p role="status" className="text-[15px] leading-[23px] text-[#204F3A]">{t("forgotSent")}</p>
        </div>
        <Link href="/login" className={cn(buttonVariants({ variant: "soft" }), "text-ink")}>
          {t("backToLogin")}
        </Link>
      </>
    );
  }

  return (
    <>
      <h1 className="font-serif text-[32px] leading-10 font-normal">{t("forgotTitle")}</h1>
      <form
        className="flex flex-col gap-[22px]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!emailOk || pending) return;
          setFailed(false);
          startTransition(async () => {
            const res = await forgotAction(email);
            if ("sent" in res) setSent(true);
            else setFailed(true);
          });
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="f-email">{t("email")}</Label>
          <Input id="f-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        {failed && (
          <p role="alert" className="text-center text-sm font-semibold text-error">{t("errors.emailInvalid")}</p>
        )}
        <div className="flex flex-col gap-2.5">
          <Button type="submit" size="lg" disabled={!emailOk || pending}>{t("forgotSubmit")}</Button>
          <SubmitHint>{emailOk ? null : t("forgotHint")}</SubmitHint>
        </div>
      </form>
    </>
  );
}
