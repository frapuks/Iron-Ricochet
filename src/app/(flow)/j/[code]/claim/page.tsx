import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BlockedNotice } from "@/components/token/blocked-notice";
import { todayInParis } from "@/lib/paris-date";
import { resolveTokenVisit } from "@/server/token-access";
import { getTokenView } from "@/server/token-view";
import { getViewer } from "@/server/viewer";
import { getViewerIdentity } from "@/server/viewer-identity";
import { ClaimFlow } from "./claim-flow";

export const metadata: Metadata = { robots: { index: false } };

export default async function ClaimPage({ params, searchParams }: PageProps<"/j/[code]/claim">) {
  const { code: rawCode } = await params;
  const { scan } = await searchParams;
  const scanned = scan === "1";

  const visit = await resolveTokenVisit(rawCode, { scanned, suffix: "/claim" });
  if (visit.kind === "notFound") notFound();
  if (visit.kind === "redirect") redirect(visit.to);
  if (visit.kind === "blocked") return <BlockedNotice until={visit.until} />;
  const { code, tokenId } = visit;

  // The claim screen is only reachable after a scan, and never by the current holder.
  if (!scanned) redirect(`/j/${code}`);
  const identity = await getViewerIdentity();
  const viewer = await getViewer(tokenId, identity);
  if (viewer.isCurrentHolder) redirect(`/j/${code}`);

  const t = await getTranslations("token");
  const view = await getTokenView(code);
  if (!view) notFound();

  return (
    <ClaimFlow
      code={code}
      mode={view.passages.length === 0 ? "origin" : "passage"}
      today={todayInParis()}
      // Passages come newest first.
      minDate={view.passages[0]?.date ?? null}
      knownPseudonym={viewer.knownPseudonym}
      accountPseudonym={identity.user ? (identity.user.pseudonymMasked ? t("masked") : identity.user.pseudonym) : null}
    />
  );
}
