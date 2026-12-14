export type PushEnv = {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  standalone: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  permission: NotificationPermission | null;
};

export type PushSupport = "ready" | "iosNeedsInstall" | "unsupported" | "denied";

/** A browser push subscription as serialised by PushSubscription.toJSON(). */
export type DeviceSubscription = { endpoint: string; keys: { p256dh: string; auth: string } };

export function detectPushSupport(env: PushEnv): PushSupport {
  const isIos =
    /iPhone|iPad|iPod/.test(env.userAgent) || (env.platform === "MacIntel" && env.maxTouchPoints > 1);
  if (isIos && !env.standalone) return "iosNeedsInstall";
  if (!env.hasServiceWorker || !env.hasPushManager) return "unsupported";
  if (env.permission === "denied") return "denied";
  return "ready";
}

/** Browser only. */
export function readPushEnv(): PushEnv {
  return {
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
    standalone:
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
    hasServiceWorker: "serviceWorker" in navigator,
    hasPushManager: "PushManager" in window,
    permission: "Notification" in window ? Notification.permission : null,
  };
}
