"use client";

import { useTranslations } from "next-intl";
import type { PushSupport } from "@/lib/push-support";
import { usePushSupport } from "@/lib/use-push-support";

/** Why this browser cannot turn push alerts on, or null when it can. */
export function pushReasonKey(support: PushSupport | null): "iosHelp" | "denied" | "unsupported" | null {
  if (support === null || support === "ready") return null;
  return support === "iosNeedsInstall" ? "iosHelp" : support;
}

/** The push reason said once for a whole group of cards, instead of under each one. */
export function PushSupportLine({ pushPublicKey }: { pushPublicKey: string | null }) {
  const t = useTranslations("alerts");
  const key = pushReasonKey(usePushSupport());
  if (pushPublicKey === null || key === null) return null;
  return <p className="text-[13px] leading-5 text-ink-muted">{t(key)}</p>;
}
