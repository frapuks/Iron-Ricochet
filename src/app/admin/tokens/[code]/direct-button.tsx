"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { QueueTargetType } from "@/server/moderation-queue";
import { directDecisionAction } from "./actions";

/** « Masquer » / « Rétablir » on one item, applied at once (no report involved). */
export function DirectButton({
  action,
  targetType,
  targetId,
  label,
  variant = "soft",
}: {
  action: "HIDE" | "RESTORE";
  targetType: QueueTargetType;
  targetId: string;
  label: string;
  variant?: "primary" | "soft";
}) {
  const t = useTranslations("admin.tokenView.errors");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<"notApplicable" | "other" | null>(null);

  function run() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await directDecisionAction({ action, targetType, targetId });
        if ("ok" in result) {
          router.refresh();
          return;
        }
        setError(result.error === "notApplicable" ? "notApplicable" : "other");
        if (result.error === "notApplicable") router.refresh();
      } catch {
        setError("other");
      }
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <Button variant={variant} size="sm" disabled={pending} onClick={run}>
        {label}
      </Button>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-error">
          {t(error)}
        </p>
      ) : null}
    </div>
  );
}
