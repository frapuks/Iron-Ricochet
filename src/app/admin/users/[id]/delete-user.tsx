"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { deleteUserAction } from "./actions";

export function DeleteUser({ userId }: { userId: string }) {
  const t = useTranslations("admin.actions");
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<"admin" | "other" | null>(null);

  function confirm() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await deleteUserAction(userId, note.trim() || undefined);
        // On success the action redirects; only a refusal comes back here.
        if (result) {
          setConfirming(false);
          setError(result.error === "admin" ? "admin" : "other");
        }
      } catch {
        setConfirming(false);
        setError("other");
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {confirming ? (
        <div className="flex flex-col gap-3 rounded-[24px] border-2 border-error p-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="delete-note">{t("note")}</Label>
            <Textarea
              id="delete-note"
              className="min-h-20"
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={pending}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" className="bg-error text-white hover:bg-error/90" disabled={pending} onClick={confirm}>
              {t("confirm", { action: t("DELETE_ACCOUNT") })}
            </Button>
            <Button variant="ghost" size="sm" disabled={pending} onClick={() => setConfirming(false)}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm font-semibold text-error">
          {t(`errors.${error}`)}
        </p>
      ) : null}
      {confirming ? null : (
        <div>
          <Button
            variant="soft"
            size="sm"
            disabled={pending}
            onClick={() => {
              setError(null);
              setNote("");
              setConfirming(true);
            }}
          >
            {t("DELETE_ACCOUNT")}
          </Button>
        </div>
      )}
    </div>
  );
}
