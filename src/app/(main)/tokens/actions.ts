"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { parsePushSubscription } from "@/lib/push-subscription-input";
import { normalizeTokenCode } from "@/lib/token-code";
import { setTokenAlert, type TokenAlerts } from "@/server/alerts";
import { getCurrentUser } from "@/server/current-user";
import { markTokenSeen } from "@/server/my-tokens";
import { getPushPublicKey } from "@/server/push";
import { removePushDevice, savePushDevice } from "@/server/push-devices";

/** Silent by design: only a user who received a passage of the token can mark it seen. */
export async function markTokenSeenAction(code: string): Promise<void> {
  if (typeof code !== "string") return;
  const user = await getCurrentUser();
  if (!user) return;
  const normalized = normalizeTokenCode(code);
  if (!normalized) return;
  const token = await db.token.findUnique({ where: { code: normalized }, select: { id: true } });
  if (!token) return;
  const received = await db.passage.count({ where: { tokenId: token.id, receiver: { userId: user.id } } });
  if (received === 0) return;
  await markTokenSeen(user.id, token.id);
}

export async function setTokenAlertAction(
  code: unknown,
  channel: unknown,
  on: unknown,
): Promise<
  { ok: true; alerts: TokenAlerts } | { error: "invalid" | "login" | "notFound" | "notHolder" | "unverified" | "pushOff" }
> {
  if (typeof code !== "string" || (channel !== "push" && channel !== "email") || typeof on !== "boolean") {
    return { error: "invalid" };
  }
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  if (channel === "push" && on && !getPushPublicKey()) return { error: "pushOff" };
  const result = await setTokenAlert(user.id, code, channel, on);
  if (!result.ok) return { error: result.reason };
  revalidatePath("/tokens");
  return { ok: true, alerts: result.alerts };
}

export async function savePushDeviceAction(input: unknown): Promise<{ ok: true } | { error: "invalid" | "login" | "pushOff" }> {
  const sub = parsePushSubscription(input, Boolean(process.env.PUSH_OUTBOX_DIR));
  if (!sub) return { error: "invalid" };
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  if (!getPushPublicKey()) return { error: "pushOff" };
  await savePushDevice(user.id, sub);
  return { ok: true };
}

export async function removePushDeviceAction(endpoint: unknown): Promise<{ ok: true } | { error: "invalid" | "login" }> {
  if (typeof endpoint !== "string" || endpoint.length === 0 || endpoint.length > 2048) return { error: "invalid" };
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  await removePushDevice(user.id, endpoint);
  return { ok: true };
}
