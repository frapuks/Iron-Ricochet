"use client";

import { Fragment, useActionState, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { lookupToken, type LookupState } from "@/app/lookup/actions";
import { SubmitHint } from "@/components/submit-hint";
import { Button } from "@/components/ui/button";
import { codeBoxesValue } from "@/lib/token-code";

const INITIAL: LookupState = {};

export function TokenCodeForm({ id = "code", className }: { id?: string; className?: string }) {
  const t = useTranslations("lookup");
  const format = useFormatter();
  const [state, action, pending] = useActionState(lookupToken, INITIAL);
  const [value, setValue] = useState("");
  // Any 12 characters can be sent: one that no code holds only finds no token.
  const complete = value.length === 12;

  let error: string | null = null;
  if (state.error === "notFound") error = t("notFound");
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
        "flex flex-col gap-2.5 rounded-[28px] border border-card-line bg-white px-4 py-5 shadow-[0_4px_20px_-2px_rgba(84,62,45,0.06)]"
      }
    >
      <label htmlFor={id} className="text-[15px] font-semibold">
        {t("label")}
      </label>
      <CodeBoxes id={id} value={value} onChange={setValue} error={error} />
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

/**
 * The 12 characters as 3 groups of 4 boxes, like a verification code. One real input lies over
 * the boxes (transparent), so typing, pasting, autofill and the phone keyboard behave as in a
 * plain field; the boxes only draw its value in capitals, the next box to fill being outlined.
 */
function CodeBoxes({
  id,
  value,
  onChange,
  error,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  error: string | null;
}) {
  const [focused, setFocused] = useState(false);
  const current = Math.min(value.length, 11);
  return (
    <div className="relative">
      <div aria-hidden="true" className="flex items-center">
        {[0, 1, 2].map((group) => (
          <Fragment key={group}>
            {group > 0 && <span className="w-2.5 shrink-0 text-center font-semibold text-ink-muted">-</span>}
            {/* The 4 boxes of a group share their borders, to leave each box as much width as possible. */}
            <div className="flex flex-1">
              {[0, 1, 2, 3].map((n) => {
                const i = group * 4 + n;
                const border = error ? "border-error" : focused && i === current ? "relative z-10 border-primary" : "border-field";
                return (
                  <span
                    key={i}
                    className={`-ml-[1.5px] flex aspect-square min-w-0 flex-1 items-center justify-center border-[1.5px] bg-white text-base font-semibold text-ink first:ml-0 first:rounded-l-[7px] last:rounded-r-[7px] ${border}`}
                  >
                    {value[i]?.toUpperCase() ?? ""}
                  </span>
                );
              })}
            </div>
          </Fragment>
        ))}
      </div>
      <input
        id={id}
        name="code"
        type="text"
        value={value}
        onChange={(e) => onChange(codeBoxesValue(e.target.value))}
        // A paste replaces the whole code (the caret is always at the end: it would be appended).
        onPaste={(e) => {
          e.preventDefault();
          onChange(codeBoxesValue(e.clipboardData.getData("text")));
        }}
        // The caret always stays after the last character: the boxes fill and empty in order.
        onSelect={(e) => {
          const end = e.currentTarget.value.length;
          if (e.currentTarget.selectionStart !== end || e.currentTarget.selectionEnd !== end) {
            e.currentTarget.setSelectionRange(end, end);
          }
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="absolute inset-0 h-full w-full cursor-text bg-transparent text-base text-transparent caret-transparent outline-none selection:bg-transparent"
      />
    </div>
  );
}
