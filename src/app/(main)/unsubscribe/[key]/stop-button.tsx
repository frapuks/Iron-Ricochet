"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { stopEmailAlertsAction } from "./actions";

export function StopButton({ unsubscribeKey }: { unsubscribeKey: string }) {
  const t = useTranslations("unsubscribe");
  const ta = useTranslations("alerts");
  const [state, setState] = useState<"idle" | "pending" | "done" | "invalid" | "error">("idle");
  if (state === "done") return <p className="text-base leading-[25px]">{t("done")}</p>;
  if (state === "invalid") return <p className="text-base leading-[25px]">{t("invalid")}</p>;
  return (
    <>
      <Button
        size="lg"
        disabled={state === "pending"}
        onClick={async () => {
          setState("pending");
          try {
            const result = await stopEmailAlertsAction(unsubscribeKey);
            setState("error" in result ? "invalid" : "done");
          } catch {
            setState("error");
          }
        }}
      >
        {t("stop")}
      </Button>
      {state === "error" && (
        <p role="status" className="text-[13px] leading-5 text-ink-muted">
          {ta("error")}
        </p>
      )}
    </>
  );
}
