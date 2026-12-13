"use server";

import { redirect } from "next/navigation";
import { getDeviceId } from "@/lib/device";
import { lookupTokenCode } from "@/server/lookup";

export type LookupState = {
  error?: "malformed" | "notFound" | "blocked";
  /** ISO date of the unblock time, when blocked. */
  until?: string;
  /** The typed value, kept so the field survives an error. */
  value?: string;
};

export async function lookupToken(_prev: LookupState, formData: FormData): Promise<LookupState> {
  const value = String(formData.get("code") ?? "");
  const deviceId = (await getDeviceId()) ?? "anonymous";
  const result = await lookupTokenCode(value, deviceId);
  if (result.ok) redirect(`/j/${result.code}?scan=1`);
  if (result.reason === "blocked") return { error: "blocked", until: result.until.toISOString(), value };
  return { error: result.reason, value };
}
