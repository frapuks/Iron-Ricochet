"use server";

import { isUnsubscribeKeyShape } from "@/lib/unsubscribe-key";
import { stopEmailAlerts } from "@/server/alerts";

/** No login: the key in the email link is the credential. */
export async function stopEmailAlertsAction(key: unknown): Promise<{ ok: true } | { error: "invalid" }> {
  if (!isUnsubscribeKeyShape(key)) return { error: "invalid" };
  const result = await stopEmailAlerts(key);
  return result.ok ? { ok: true } : { error: "invalid" };
}
