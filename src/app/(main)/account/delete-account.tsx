"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SubmitHint } from "@/components/submit-hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteAccountMissing } from "@/lib/auth-hint";
import { deleteAccountSchema } from "@/lib/auth-input";
import { deleteAccountAction } from "./actions";

type Mode = "erase" | "keepAnonymous";
const MODES: Mode[] = ["erase", "keepAnonymous"];

export function DeleteAccount() {
  const t = useTranslations("account");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<"invalid" | "wrongPassword" | "throttled" | "admin" | "busy" | null>(null);
  const [pending, startTransition] = useTransition();
  const parsed = deleteAccountSchema.safeParse({ mode, currentPassword: password });
  const missing = deleteAccountMissing({ modeOk: mode !== null, passwordOk: password.length > 0 });
  const items = new Intl.ListFormat(locale, { type: "conjunction" }).format(missing.map((m) => t(`missing.${m}`)));

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="delete-account"
        onClick={() => setOpen((v) => !v)}
        className="h-[52px] cursor-pointer rounded-full border-[1.5px] border-error bg-transparent text-[15px] font-semibold text-error"
      >
        {t("deleteAccount")}
      </button>
      {open && (
        <form
          id="delete-account"
          className="flex flex-col gap-2.5 rounded-3xl bg-error-soft p-[18px]"
          onSubmit={(e) => {
            e.preventDefault();
            if (!parsed.success || pending) return;
            setError(null);
            startTransition(async () => {
              // On success the action redirects, so a returned value is always an error.
              const res = await deleteAccountAction(parsed.data);
              if (res) setError(res.error);
            });
          }}
        >
          <p className="text-[15px] font-semibold text-error-ink">{t("deleteQuestion")}</p>
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={`min-h-[52px] cursor-pointer rounded-2xl bg-white px-4 py-2.5 text-left text-[15px] font-semibold text-ink ${
                mode === m ? "outline-2 outline-error" : ""
              }`}
            >
              {t(`deleteMode.${m}`)}
            </button>
          ))}
          {mode && <p className="text-sm text-error-ink">{t(`deleteConsequence.${mode}`)}</p>}
          <div className="flex flex-col gap-2">
            <Label htmlFor="delete-password">{t("deletePassword")}</Label>
            <Input
              id="delete-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="text-center text-sm font-semibold text-error">
              {t(`errors.${error}`)}
            </p>
          )}
          <Button
            type="submit"
            variant="danger"
            disabled={!parsed.success || pending}
            className="h-auto min-h-[52px] py-3 text-[15px] whitespace-normal"
          >
            {t("deleteSubmit")}
          </Button>
          <SubmitHint>{missing.length > 0 ? t("deleteHint", { items }) : null}</SubmitHint>
        </form>
      )}
    </>
  );
}
