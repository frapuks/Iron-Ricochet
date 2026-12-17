import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { normalizeTokenCode } from "@/lib/token-code";

export type TokenAlerts = { push: boolean; email: boolean };
export type AlertChannel = "push" | "email";

const NONE: TokenAlerts = { push: false, email: false };

export async function hasReceivedToken(userId: string, tokenId: string): Promise<boolean> {
  // A disputed passage is not part of the chain: it gives no alerts.
  return (await db.passage.count({ where: { tokenId, disputed: false, receiver: { userId } } })) > 0;
}

export async function getTokenAlerts(userId: string, tokenId: string): Promise<TokenAlerts> {
  const row = await db.tokenSubscription.findUnique({
    where: { userId_tokenId: { userId, tokenId } },
    select: { push: true, email: true },
  });
  return row ?? NONE;
}

/** Keyed by token code. */
export async function listTokenAlerts(userId: string): Promise<Map<string, TokenAlerts>> {
  const rows = await db.tokenSubscription.findMany({
    where: { userId },
    select: { push: true, email: true, token: { select: { code: true } } },
  });
  return new Map(rows.map((r) => [r.token.code, { push: r.push, email: r.email }]));
}

/** The row is created on the first toggle. Email can only be turned on for a verified address. */
export async function setTokenAlert(
  userId: string,
  code: string,
  channel: AlertChannel,
  on: boolean,
): Promise<{ ok: true; alerts: TokenAlerts } | { ok: false; reason: "notFound" | "notHolder" | "unverified" }> {
  const normalized = normalizeTokenCode(code);
  if (!normalized) return { ok: false, reason: "notFound" };
  const token = await db.token.findUnique({ where: { code: normalized }, select: { id: true } });
  if (!token) return { ok: false, reason: "notFound" };
  if (!(await hasReceivedToken(userId, token.id))) return { ok: false, reason: "notHolder" };
  if (channel === "email" && on) {
    const user = await db.user.findUnique({ where: { id: userId }, select: { emailVerified: true } });
    if (!user?.emailVerified) return { ok: false, reason: "unverified" };
  }
  const row = await db.tokenSubscription.upsert({
    where: { userId_tokenId: { userId, tokenId: token.id } },
    create: { userId, tokenId: token.id, [channel]: on, unsubscribeKey: randomBytes(32).toString("base64url") },
    update: { [channel]: on },
    select: { push: true, email: true },
  });
  return { ok: true, alerts: row };
}

/** Read only: a mail scanner opening the link must change nothing. */
export async function findUnsubscribe(key: string): Promise<{ code: string; email: boolean } | null> {
  const row = await db.tokenSubscription.findUnique({
    where: { unsubscribeKey: key },
    select: { email: true, token: { select: { code: true } } },
  });
  return row ? { code: row.token.code, email: row.email } : null;
}

export async function stopEmailAlerts(key: string): Promise<{ ok: true; code: string } | { ok: false }> {
  const found = await findUnsubscribe(key);
  if (!found) return { ok: false };
  await db.tokenSubscription.updateMany({ where: { unsubscribeKey: key }, data: { email: false } });
  return { ok: true, code: found.code };
}
