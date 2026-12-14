"use server";

import { getLocale } from "next-intl/server";
import { getDeviceId } from "@/lib/device";
import { reportInputSchema, type ReportInput } from "@/lib/report-input";
import { getCurrentUser } from "@/server/current-user";
import { sendInBackground } from "@/server/mail-queue";
import { fileReport } from "@/server/reports";
import { getViewerIdentity } from "@/server/viewer-identity";

export type ReportActionError = "invalid" | "notFound" | "emailRequired" | "notAllowed" | "limit" | "already";

export async function reportAction(
  input: ReportInput,
): Promise<{ ok: true; hidden: boolean } | { error: ReportActionError }> {
  // Server actions take any client payload: a non-object is refused, not a crash.
  const parsed = reportInputSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };

  const [identity, user, deviceId, rawLocale] = await Promise.all([
    getViewerIdentity(),
    getCurrentUser(),
    getDeviceId(),
    getLocale(),
  ]);
  const result = await fileReport(parsed.data, {
    identity,
    userEmail: user?.email ?? null,
    deviceId,
    locale: rawLocale === "en" ? "en" : "fr",
  });
  if (!result.ok) return { error: result.reason };
  sendInBackground(result.mails);
  return { ok: true, hidden: result.hidden };
}
