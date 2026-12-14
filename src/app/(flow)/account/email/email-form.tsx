"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SubmitHint } from "@/components/submit-hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changeEmailMissing } from "@/lib/auth-hint";
import { changeEmailSchema } from "@/lib/auth-input";
import { changeEmailAction, type ChangeEmailError } from "./actions";

export function EmailForm() {
  const t = useTranslations("account");
  const locale = useLocale();
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<ChangeEmailError | null>(null);
  const [pending, startTransition] = useTransition();
  const parsed = changeEmailSchema.safeParse({ newEmail, currentPassword });
  const missing = changeEmailMissing({
    emailOk: changeEmailSchema.shape.newEmail.safeParse(newEmail).success,
    passwordOk: currentPassword.length > 0,
  });
  const items = new Intl.ListFormat(locale, { type: "conjunction" }).format(missing.map((m) => t(`missing.${m}`)));

  if (sentTo) {
    return (
      <>
        <h1 className="font-serif text-[32px] leading-10 font-normal">{t("emailTitle")}</h1>
        <p role="status" className="rounded-[20px] bg-[#EDF3F0] p-4 text-[15px] leading-[23px] text-[#204F3A]">
          {t("emailSent", { email: sentTo })}
        </p>
      </>
    );
  }

  return (
    <>
      <h1 className="font-serif text-[32px] leading-10 font-normal">{t("emailTitle")}</h1>
      <form
        className="flex flex-col gap-[22px]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!parsed.success || pending) return;
          setError(null);
          startTransition(async () => {
            const res = await changeEmailAction({ newEmail, currentPassword });
            if ("sent" in res) setSentTo(res.sent);
            else setError(res.error);
          });
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="new-email">{t("newEmail")}</Label>
          <Input id="new-email" type="email" autoComplete="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="current-password">{t("currentPassword")}</Label>
          <Input
            id="current-password"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
        </div>
        {error && (
          <p role="alert" className="text-center text-sm font-semibold text-error">{t(`errors.${error}`)}</p>
        )}
        <div className="flex flex-col gap-2.5">
          <Button type="submit" size="lg" disabled={!parsed.success || pending}>{t("emailSubmit")}</Button>
          <SubmitHint>{missing.length > 0 ? t("hint", { items }) : null}</SubmitHint>
        </div>
      </form>
    </>
  );
}
