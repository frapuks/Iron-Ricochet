"use server";

import { getLocale } from "next-intl/server";
import { getDeviceId } from "@/lib/device";
import { reportInputSchema, type ReportInput } from "@/lib/report-input";
import { isBusyError } from "@/server/busy-error";
import { getCurrentUser } from "@/server/current-user";
import { sendInBackground } from "@/server/mail-queue";
import { fileReport, type FileReportResult } from "@/server/reports";
import { getViewerIdentity } from "@/server/viewer-identity";

export type ReportActionError =
  | "invalid"
  | "notFound"
  | "emailRequired"
  | "notAllowed"
  | "limit"
  | "already"
  | "busy"
  | "failed";

export async function reportAction(
  input: ReportInput,
): Promise<{ ok: true; hidden: boolean } | { error: ReportActionError }> {
  // Server actions take any client payload: a non-object is refused, not a crash.
  const parsed = reportInputSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" };

  let result: FileReportResult;
  try {
    const [identity, user, deviceId, rawLocale] = await Promise.all([
      getViewerIdentity(),
      getCurrentUser(),
      getDeviceId(),
      getLocale(),
    ]);
    result = await fileReport(parsed.data, {
      identity,
      userEmail: user?.email ?? null,
      deviceId,
      locale: rawLocale === "en" ? "en" : "fr",
    });
  } catch (e) {
    // Lock wait on a much-reported story: nothing was written, the person can retry.
    if (isBusyError(e)) return { error: "busy" };
    // Anything else stays in the sheet instead of replacing the token page with the error page.
    console.error("Could not file a report:", e instanceof Error ? e.message : "unknown error");
    return { error: "failed" };
  }
  if (!result.ok) return { error: result.reason };
  sendInBackground(result.mails);
  return { ok: true, hidden: result.hidden };
}
