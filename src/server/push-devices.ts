import { db } from "@/lib/db";
import type { DeviceSubscription } from "@/lib/push-support";

export const MAX_PUSH_DEVICES = 10;

/**
 * A device is its endpoint: saving one that another account owns moves it here.
 * An account keeps its 10 newest devices.
 */
export async function savePushDevice(userId: string, sub: DeviceSubscription, now: Date = new Date()): Promise<void> {
  await db.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    create: { userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, createdAt: now },
    update: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth, createdAt: now },
  });
  const stale = await db.pushSubscription.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: MAX_PUSH_DEVICES,
    select: { id: true },
  });
  if (stale.length > 0) {
    await db.pushSubscription.deleteMany({ where: { id: { in: stale.map((d) => d.id) } } });
  }
}

export async function removePushDevice(userId: string, endpoint: string): Promise<void> {
  await db.pushSubscription.deleteMany({ where: { userId, endpoint } });
}
