import { isIP } from "node:net";
import { z } from "zod";
import type { DeviceSubscription } from "./push-support";

const MAX_ENDPOINT_LENGTH = 2048;

/** Hosts of the browser push services; a leading dot means "any subdomain". */
const ALLOWED_HOSTS = ["fcm.googleapis.com", ".push.services.mozilla.com", ".notify.windows.com", ".push.apple.com"];

function hostAllowed(host: string): boolean {
  return ALLOWED_HOSTS.some((allowed) => (allowed.startsWith(".") ? host.endsWith(allowed) : host === allowed));
}

/**
 * The server POSTs to the endpoint, so it must be a known push service (SSRF guard).
 * `anyHost` (dev and e2e, when pushes go to a file outbox) lifts the host list, never the https rule.
 */
export function isAllowedPushEndpoint(endpoint: string, anyHost: boolean): boolean {
  if (endpoint.length > MAX_ENDPOINT_LENGTH) return false;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  // WHATWG hostnames are lowercased; an IPv6 literal keeps its brackets.
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) !== 0) return false;
  return anyHost || hostAllowed(host);
}

function decodedLength(value: string): number | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  return Buffer.from(value, "base64url").length;
}

const keysSchema = z.object({
  p256dh: z.string().refine((v) => {
    if (decodedLength(v) !== 65) return false;
    return Buffer.from(v, "base64url")[0] === 0x04;
  }),
  auth: z.string().refine((v) => decodedLength(v) === 16),
});

const baseSchema = z.object({ endpoint: z.string().max(MAX_ENDPOINT_LENGTH), keys: keysSchema });

export const pushSubscriptionSchema = baseSchema.refine((s) => isAllowedPushEndpoint(s.endpoint, false));

export function parsePushSubscription(input: unknown, anyHost: boolean): DeviceSubscription | null {
  const parsed = baseSchema.safeParse(input);
  if (!parsed.success || !isAllowedPushEndpoint(parsed.data.endpoint, anyHost)) return null;
  const { endpoint, keys } = parsed.data;
  return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}
