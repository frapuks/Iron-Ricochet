"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { DecisionAction } from "@/server/moderation-queue";
import { decideReportAction } from "./actions";

const ALL: DecisionAction[] = ["REJECT", "HIDE", "DELETE", "MARK_DISPUTED", "REPLACE_PSEUDONYM", "DELETE_ACCOUNT"];
const IN_RECORD_ON_MOBILE: DecisionAction[] = ["DELETE", "MARK_DISPUTED", "REPLACE_PSEUDONYM", "DELETE_ACCOUNT"];
const NEEDS_CONFIRMATION: DecisionAction[] = ["DELETE", "DELETE_ACCOUNT"];

type ErrorKey = "alreadyHandled" | "notApplicable" | "admin" | "other";

export function DecisionButtons({
  reportKey,
  available,
}: {
  reportKey: string;
  available: Record<DecisionAction, boolean>;
}) {
  const t = useTranslations("admin");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState<DecisionAction | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<ErrorKey | null>(null);

  function decide(action: DecisionAction, comment?: string) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await decideReportAction(reportKey, action, comment || undefined);
        if ("ok" in result) {
          router.push(result.next ? `/admin/reports?item=${encodeURIComponent(result.next)}` : "/admin/reports");
          router.refresh();
          return;
        }
        setConfirming(null);
        setError(
          result.error === "alreadyHandled" || result.error === "notApplicable" || result.error === "admin"
            ? result.error
            : "other",
        );
      } catch {
        setConfirming(null);
        setError("other");
      }
    });
  }

  function choose(action: DecisionAction) {
    setError(null);
    if (NEEDS_CONFIRMATION.includes(action)) {
      setNote("");
      setConfirming(action);
    } else {
      decide(action);
    }
  }

  function button(action: DecisionAction, variant: "primary" | "soft", className?: string) {
    return (
      <Button
        key={action}
        variant={variant}
        size="sm"
        className={className}
        disabled={pending || !available[action]}
        onClick={() => choose(action)}
      >
        {t(`actions.${action}`)}
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {confirming ? (
        <div className="flex flex-col gap-3 rounded-[24px] border-2 border-error p-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="decision-note">{t("actions.note")}</Label>
            <Textarea
              id="decision-note"
              className="min-h-20"
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={pending}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              className="bg-error text-white hover:bg-error/90"
              disabled={pending}
              onClick={() => decide(confirming, note.trim())}
            >
              {t("actions.confirm", { action: t(`actions.${confirming}`) })}
            </Button>
            <Button variant="ghost" size="sm" disabled={pending} onClick={() => setConfirming(null)}>
              {t("actions.cancel")}
            </Button>
          </div>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm font-semibold text-error">
          {t(`actions.errors.${error}`)}
        </p>
      ) : null}
      <div className="hidden flex-wrap gap-2 lg:flex">
        {ALL.map((a) => button(a, a === "HIDE" ? "primary" : "soft"))}
      </div>
      <div className="flex flex-wrap gap-2 lg:hidden">{IN_RECORD_ON_MOBILE.map((a) => button(a, "soft"))}</div>
      <div className="fixed inset-x-0 bottom-0 z-10 flex gap-3 border-t border-card-line bg-linen px-4 py-3 lg:hidden">
        {button("REJECT", "soft", "flex-1")}
        {button("HIDE", "primary", "flex-1")}
      </div>
    </div>
  );
}
