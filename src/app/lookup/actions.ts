"use server";

import { redirect } from "next/navigation";
import { getDeviceId } from "@/lib/device";
import { lookupTokenCode } from "@/server/lookup";

export type LookupState = {
  error?: "notFound" | "blocked";
  /** ISO date of the unblock time, when blocked. */
  until?: string;
};

export async function lookupToken(_prev: LookupState, formData: FormData): Promise<LookupState> {
  const value = String(formData.get("code") ?? "");
  // The proxy always issues a device cookie; "anonymous" is only a defensive fallback.
  const deviceId = (await getDeviceId()) ?? "anonymous";
  const result = await lookupTokenCode(value, deviceId);
  if (result.ok) redirect(`/j/${result.code}?scan=1`);
  if (result.reason === "blocked") return { error: "blocked", until: result.until.toISOString() };
  // 12 characters that no code can hold (0, O, 1, I, L...) simply match no token.
  return { error: "notFound" };
}
