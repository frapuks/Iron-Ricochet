import { randomBytes } from "node:crypto";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import webpush from "web-push";
import { db } from "@/lib/db";
import { isAllowedPushEndpoint } from "@/lib/push-subscription-input";

export type PushPayload = { title: string; body: string; url: string; tag: string };
export type PushDevice = { id: string; endpoint: string; p256dh: string; auth: string };
export type PushConfig = { publicKey: string; privateKey: string; subject: string };
export type PushTransport = { send(device: PushDevice, payload: PushPayload): Promise<"sent" | "gone"> };

export const PUSH_TTL_SECONDS = 86_400;
export const PUSH_CONCURRENCY = 4;

export function readPushConfig(env: NodeJS.ProcessEnv): PushConfig | null {
  const publicKey = env.VAPID_PUBLIC_KEY;
  const privateKey = env.VAPID_PRIVATE_KEY;
  const subject = env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) return null;
  return { publicKey, privateKey, subject };
}

export function getPushPublicKey(): string | null {
  return readPushConfig(process.env)?.publicKey ?? null;
}

export function createPushTransport(env: NodeJS.ProcessEnv): PushTransport | null {
  const config = readPushConfig(env);
  if (!config) return null;

  if (env.PUSH_OUTBOX_DIR) {
    const dir = env.PUSH_OUTBOX_DIR;
    return {
      async send(device, payload) {
        await mkdir(dir, { recursive: true });
        const name = `${Date.now()}-${randomBytes(4).toString("hex")}`;
        const final = path.join(dir, `${name}.json`);
        const tmp = `${final}.tmp`;
        const body = { endpoint: device.endpoint, payload, createdAt: new Date().toISOString() };
        await writeFile(tmp, JSON.stringify(body, null, 2), "utf8");
        await rename(tmp, final);
        return "sent";
      },
    };
  }

  const vapidDetails = { subject: config.subject, publicKey: config.publicKey, privateKey: config.privateKey };
  return {
    async send(device, payload) {
      // Defence in depth (SSRF): a row saved while pushes went to the outbox may hold any host. Never POST to it; prune it.
      if (!isAllowedPushEndpoint(device.endpoint, false)) return "gone";
      try {
        await webpush.sendNotification(
          { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
          JSON.stringify(payload),
          { vapidDetails, TTL: PUSH_TTL_SECONDS, urgency: "normal", timeout: 10_000 },
        );
        return "sent";
      } catch (err) {
        const status = (err as { statusCode?: unknown }).statusCode;
        if (status === 404 || status === 410) return "gone";
        throw err;
      }
    },
  };
}

let transport: PushTransport | null | undefined;

function endpointHost(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return "unknown host";
  }
}

/** Never throws: a failing device is logged (host only) and the others are still sent. */
export async function sendPushes(
  items: { device: PushDevice; payload: PushPayload }[],
  override?: PushTransport | null,
): Promise<void> {
  const t = override === undefined ? (transport ??= createPushTransport(process.env)) : override;
  if (!t || items.length === 0) return;

  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const { device, payload } = items[next++];
      const host = endpointHost(device.endpoint);
      let result: "sent" | "gone";
      try {
        result = await t!.send(device, payload);
      } catch {
        // Never log the error itself (it can hold the endpoint) nor the full endpoint.
        console.error(`[push] send failed ${host}`);
        continue;
      }
      if (result === "gone") {
        try {
          await db.pushSubscription.deleteMany({ where: { id: device.id } });
        } catch {
          console.error(`[push] cleanup failed ${host}`);
        }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(PUSH_CONCURRENCY, items.length) }, worker));
}
