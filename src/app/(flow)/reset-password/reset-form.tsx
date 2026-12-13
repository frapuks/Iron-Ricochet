"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { SubmitHint } from "@/components/submit-hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { passwordSchema } from "@/lib/auth-input";
import { resetAction } from "./actions";

export function ResetForm({ token }: { token: string }) {
  const t = useTranslations("auth");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<"invalid" | "expired" | null>(null);
  const [pending, startTransition] = useTransition();
  const ok = passwordSchema.safeParse(password).success;

  return (
    <>
      <h1 className="font-serif text-[32px] leading-10 font-normal">{t("resetTitle")}</h1>
      <form
        className="flex flex-col gap-[22px]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ok || pending) return;
          setError(null);
          startTransition(async () => {
            // On success the action redirects, so a returned value is always an error.
            const res = await resetAction(token, password);
            if (res) setError(res.error);
          });
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="r-password">{t("resetPasswordLabel")}</Label>
          <Input
            id="r-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {error && (
          <p role="alert" className="text-center text-sm font-semibold text-error">
            {error === "expired" ? (
              <>
                {t("linkExpired")}{" "}
                <Link href="/login/forgot" className="text-primary underline">{t("requestNewLink")}</Link>
              </>
            ) : (
              t("errors.passwordTooShort")
            )}
          </p>
        )}
        <div className="flex flex-col gap-2.5">
          <Button type="submit" size="lg" disabled={!ok || pending}>{t("resetSubmit")}</Button>
          <SubmitHint>{ok ? null : t("resetHint")}</SubmitHint>
        </div>
      </form>
    </>
  );
}
