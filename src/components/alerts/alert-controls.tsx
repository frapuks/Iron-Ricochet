"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { savePushDeviceAction, setTokenAlertAction } from "@/app/(main)/tokens/actions";
import { Switch } from "@/components/ui/switch";
import { subscribeThisDevice } from "@/lib/push-client";
import { usePushSupport } from "@/lib/use-push-support";
import { pushReasonKey } from "./push-support-line";
import type { TokenAlerts } from "@/server/alerts";

type Channel = "push" | "email";
type Notice = "denied" | "error" | null;

type Props = {
  code: string;
  initial: TokenAlerts;
  pushPublicKey: string | null;
  emailVerified: boolean;
  variant: "compact" | "switches";
  /** Off when the page says the push and email reasons once for several cards. */
  reasons?: boolean;
  /** The account's global alerts switch is off: every switch is greyed out. */
  alertsOff?: boolean;
};

const bellIcon = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" />
    <path d="M10 21h4" />
  </svg>
);
const mailIcon = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M3 7l9 6 9-6" />
  </svg>
);

export function AlertControls({ code, initial, pushPublicKey, emailVerified, variant, reasons = true, alertsOff = false }: Props) {
  const t = useTranslations("alerts");
  const [alerts, setAlerts] = useState<TokenAlerts>(initial);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const support = usePushSupport();

  async function turnOn(channel: Channel): Promise<boolean> {
    if (channel === "push") {
      // First call of the click handler: the permission prompt needs the user gesture.
      const device = await subscribeThisDevice(pushPublicKey ?? "");
      if (device === "denied") {
        setNotice("denied");
        return false;
      }
      if (device === "failed") {
        setNotice("error");
        return false;
      }
      const saved = await savePushDeviceAction(device);
      if ("error" in saved) {
        setNotice("error");
        return false;
      }
    }
    return true;
  }

  async function toggle(channel: Channel) {
    const next = !alerts[channel];
    const before = alerts;
    setNotice(null);
    setPending(true);
    setAlerts({ ...alerts, [channel]: next });
    try {
      if (next && !(await turnOn(channel))) {
        setAlerts(before);
        return;
      }
      const result = await setTokenAlertAction(code, channel, next);
      if ("error" in result) {
        setAlerts(before);
        setNotice("error");
        return;
      }
      setAlerts(result.alerts);
    } catch {
      setAlerts(before);
      setNotice("error");
    } finally {
      setPending(false);
    }
  }

  const showPush = pushPublicKey !== null;
  const pushUsable = support === "ready";
  // Turning a switch off always works; only turning on needs a usable browser.
  const pushDisabled = alertsOff || pending || (!alerts.push && !pushUsable);
  const emailBlocked = !emailVerified && !alerts.email;
  const emailDisabled = alertsOff || pending || emailBlocked;

  const reasonKey = alerts.push || alertsOff ? null : pushReasonKey(support);
  // With reasons off, the page says it once above its cards (PushSupportLine).
  const pushReason = reasons && showPush && reasonKey !== null ? t(reasonKey) : null;
  const showPushControl = showPush && support !== null && (support !== "iosNeedsInstall" || alerts.push);

  const lines = [
    notice === "denied" ? t("denied") : null,
    notice === "error" ? t("error") : null,
    // After a denial the support line would repeat the same sentence.
    notice === "denied" && support === "denied" ? null : pushReason,
  ].filter((l): l is string => l !== null);
  const emailLine = reasons && emailBlocked && !alertsOff;
  const offLine = reasons && alertsOff;

  const feedback = (
    <>
      {lines.map((line) => (
        <p key={line} role="status" className="text-[13px] leading-5 text-ink-muted">
          {line}
        </p>
      ))}
      {offLine && <AlertsOffLine />}
      {emailLine && (
        <p className="text-[13px] leading-5 text-ink-muted">
          {t("unverified")}{" "}
          <Link href="/account" className="font-semibold text-primary underline">
            {t("unverifiedLink")}
          </Link>
        </p>
      )}
    </>
  );

  if (variant === "compact") {
    const cell = (channel: Channel, label: string, icon: React.ReactNode, disabled: boolean) => (
      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-[18px] bg-[#FCF2EC] py-0.5 pr-1.5 pl-3">
        <span className="shrink-0 text-ink-muted">{icon}</span>
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{label}</span>
        <Switch aria-label={label} checked={alerts[channel]} disabled={disabled} onCheckedChange={() => void toggle(channel)} />
      </div>
    );
    return (
      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          {showPushControl && cell("push", t("push"), bellIcon, pushDisabled)}
          {cell("email", t("email"), mailIcon, emailDisabled)}
        </div>
        {feedback}
      </div>
    );
  }

  const row = (channel: Channel, label: string, icon: React.ReactNode, disabled: boolean) => (
    <div className="flex items-center gap-3 rounded-[18px] bg-[#FCF2EC] py-2.5 pr-3 pl-4">
      <span className="text-ink-muted">{icon}</span>
      <span className="flex-1 text-[15px] font-medium">{label}</span>
      <Switch
        aria-label={label}
        checked={alerts[channel]}
        disabled={disabled}
        onCheckedChange={() => void toggle(channel)}
      />
    </div>
  );
  return (
    <div className="flex flex-col gap-3.5">
      {showPushControl && row("push", t("pushSwitch"), bellIcon, pushDisabled)}
      {row("email", t("email"), mailIcon, emailDisabled)}
      {feedback}
    </div>
  );
}

/** Why the switches are grey while the account's global alerts switch is off, and where to turn it back on. */
export function AlertsOffLine() {
  const t = useTranslations("alerts");
  return (
    <p className="text-[13px] leading-5 text-ink-muted">
      {t("globalOff")}{" "}
      <Link href="/account" className="font-semibold text-primary underline">
        {t("globalOffLink")}
      </Link>
    </p>
  );
}
