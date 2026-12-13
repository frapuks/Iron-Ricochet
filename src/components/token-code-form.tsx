"use client";

import { useActionState, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { lookupToken, type LookupState } from "@/app/lookup/actions";
import { SubmitHint } from "@/components/submit-hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normalizeTokenCode } from "@/lib/token-code";

const INITIAL: LookupState = {};

export function TokenCodeForm({ id = "code", className }: { id?: string; className?: string }) {
  const t = useTranslations("lookup");
  const format = useFormatter();
  const [state, action, pending] = useActionState(lookupToken, INITIAL);
  const [value, setValue] = useState("");
  const complete = normalizeTokenCode(value) !== null;

  let error: string | null = null;
  if (state.error === "malformed") error = t("malformed");
  else if (state.error === "notFound") error = t("notFound");
  else if (state.error === "blocked" && state.until) {
    const time = format.dateTime(new Date(state.until), {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    error = t("blocked", { time });
  }

  return (
    <form
      action={action}
      className={
        className ??
        "flex flex-col gap-2.5 rounded-[28px] border border-card-line bg-white p-5 shadow-[0_4px_20px_-2px_rgba(84,62,45,0.06)]"
      }
    >
      <label htmlFor={id} className="text-[15px] font-semibold">
        {t("label")}
      </label>
      <Input
        id={id}
        name="code"
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={t("placeholder")}
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="font-semibold tracking-[0.12em]"
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-error">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="md" disabled={!complete || pending}>
        {t("submit")}
      </Button>
      <SubmitHint>{complete ? null : t("hint")}</SubmitHint>
    </form>
  );
}
