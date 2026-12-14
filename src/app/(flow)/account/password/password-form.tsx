"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SubmitHint } from "@/components/submit-hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changePasswordMissing } from "@/lib/auth-hint";
import { changePasswordSchema } from "@/lib/auth-input";
import { changePasswordAction } from "./actions";

export function PasswordForm() {
  const t = useTranslations("account");
  const locale = useLocale();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<"invalid" | "wrongPassword" | "throttled" | null>(null);
  const [pending, startTransition] = useTransition();
  const ok = changePasswordSchema.safeParse({ currentPassword, newPassword }).success;
  const missing = changePasswordMissing({
    currentOk: currentPassword.length > 0,
    newOk: changePasswordSchema.shape.newPassword.safeParse(newPassword).success,
  });
  const items = new Intl.ListFormat(locale, { type: "conjunction" }).format(missing.map((m) => t(`missing.${m}`)));

  return (
    <>
      <h1 className="font-serif text-[32px] leading-10 font-normal">{t("passwordTitle")}</h1>
      <form
        className="flex flex-col gap-[22px]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ok || pending) return;
          setError(null);
          startTransition(async () => {
            // On success the action redirects, so a returned value is always an error.
            const res = await changePasswordAction({ currentPassword, newPassword });
            if (res) setError(res.error);
          });
        }}
      >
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
        <div className="flex flex-col gap-2">
          <Label htmlFor="new-password">{t("newPassword")}</Label>
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </div>
        {error && (
          <p role="alert" className="text-center text-sm font-semibold text-error">{t(`errors.${error}`)}</p>
        )}
        <div className="flex flex-col gap-2.5">
          <Button type="submit" size="lg" disabled={!ok || pending}>{t("passwordSubmit")}</Button>
          <SubmitHint>{missing.length > 0 ? t("hint", { items }) : null}</SubmitHint>
        </div>
      </form>
    </>
  );
}
