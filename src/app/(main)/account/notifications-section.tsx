"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { removePushDeviceAction, savePushDeviceAction } from "@/app/(main)/tokens/actions";
import { setAlertsEnabledAction } from "./actions";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { currentPushSubscription, subscribeThisDevice, unsubscribeThisDevice } from "@/lib/push-client";
import { usePushSupport } from "@/lib/use-push-support";

export function NotificationsSection({
  pushPublicKey,
  alertsEnabled: initialAlertsEnabled = true,
}: {
  pushPublicKey: string | null;
  /** The global switch: off, no push and no email for any token. */
  alertsEnabled?: boolean;
}) {
  const t = useTranslations("account.notifications");
  const ta = useTranslations("alerts");
  const support = usePushSupport();
  const [on, setOn] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<"denied" | "error" | null>(null);
  const [alertsEnabled, setAlertsEnabled] = useState(initialAlertsEnabled);
  const [savingGlobal, setSavingGlobal] = useState(false);
  const [globalFailed, setGlobalFailed] = useState(false);

  async function toggleGlobal(next: boolean) {
    setGlobalFailed(false);
    setSavingGlobal(true);
    setAlertsEnabled(next);
    try {
      const res = await setAlertsEnabledAction(next);
      if ("error" in res) throw new Error(res.error);
    } catch {
      setAlertsEnabled(!next);
      setGlobalFailed(true);
    } finally {
      setSavingGlobal(false);
    }
  }

  useEffect(() => {
    if (pushPublicKey === null) return;
    let alive = true;
    void currentPushSubscription().then((sub) => {
      if (alive) setOn(sub !== null);
    });
    return () => {
      alive = false;
    };
  }, [pushPublicKey]);

  async function enable() {
    setError(null);
    setPending(true);
    try {
      // First call of the click handler: the permission prompt needs the user gesture.
      const device = await subscribeThisDevice(pushPublicKey ?? "");
      if (device === "denied") return setError("denied");
      if (device === "failed") return setError("error");
      const saved = await savePushDeviceAction(device);
      if ("error" in saved) return setError("error");
      setOn(true);
    } catch {
      setError("error");
    } finally {
      setPending(false);
    }
  }

  async function disable() {
    setError(null);
    setPending(true);
    try {
      const endpoint = await unsubscribeThisDevice();
      if (endpoint) await removePushDeviceAction(endpoint);
      setOn(false);
    } catch {
      setError("error");
    } finally {
      setPending(false);
    }
  }

  const reason =
    support === "iosNeedsInstall"
      ? ta("iosHelp")
      : support === "unsupported"
        ? ta("unsupported")
        : support === "denied" && !on
          ? ta("denied")
          : null;
  const usable = support === "ready" || (support !== null && on === true);
  const errorLine = error === "denied" ? ta("denied") : error === "error" ? ta("error") : null;
  // After a denied prompt the browser reports "denied" too: the reason line already says it.
  const showError = errorLine !== null && (usable || errorLine !== reason);

  return (
    <section className="flex flex-col gap-3 rounded-[28px] border border-card-line bg-white p-[22px] shadow-[0_4px_20px_-2px_rgba(84,62,45,0.06)]">
      <h2 className="font-serif text-[22px] font-normal">{t("title")}</h2>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[15px] font-medium">{t("global")}</span>
        <Switch
          aria-label={t("global")}
          checked={alertsEnabled}
          disabled={savingGlobal}
          onCheckedChange={(next) => void toggleGlobal(next)}
        />
      </div>
      {globalFailed && (
        <p role="status" className="text-[13px] leading-5 text-ink-muted">
          {ta("error")}
        </p>
      )}
      {alertsEnabled && pushPublicKey !== null && support !== null && on !== null && (
        <>
          {usable ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-[15px] font-medium">{t("device")}</span>
              {on ? (
                <Button variant="soft" size="sm" className="h-11 text-ink" disabled={pending} onClick={() => void disable()}>
                  {t("disable")}
                </Button>
              ) : (
                <Button size="sm" className="h-11" disabled={pending} onClick={() => void enable()}>
                  {t("enable")}
                </Button>
              )}
            </div>
          ) : (
            reason && <p className="text-[13px] leading-5 text-ink-muted">{reason}</p>
          )}
          {showError && (
            <p role="status" className="text-[13px] leading-5 text-ink-muted">
              {errorLine}
            </p>
          )}
        </>
      )}
    </section>
  );
}
