import type { DeviceSubscription } from "./push-support";

export function urlBase64ToUint8Array(s: string): Uint8Array {
  const padded = s + "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function toDeviceSubscription(subscription: PushSubscription): DeviceSubscription | null {
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) return null;
  return { endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } };
}

/** The subscription of this browser, if any. Never registers the worker. */
export async function currentPushSubscription(): Promise<DeviceSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  return subscription ? toDeviceSubscription(subscription) : null;
}

export async function subscribeThisDevice(publicKey: string): Promise<DeviceSubscription | "denied" | "failed"> {
  try {
    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    const registration = await navigator.serviceWorker.ready;
    if ((await Notification.requestPermission()) !== "granted") return "denied";
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
    });
    return toDeviceSubscription(subscription) ?? "failed";
  } catch {
    return "failed";
  }
}

/** Unsubscribes this browser and returns the endpoint it had, or null. */
export async function unsubscribeThisDevice(): Promise<string | null> {
  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return null;
    const { endpoint } = subscription;
    await subscription.unsubscribe();
    return endpoint;
  } catch {
    return null;
  }
}
