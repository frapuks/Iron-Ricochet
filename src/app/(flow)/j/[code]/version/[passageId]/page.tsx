import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BlockedNotice } from "@/components/token/blocked-notice";
import { canAddGiverVersion } from "@/lib/can-add-giver-version";
import { resolveTokenVisit } from "@/server/token-access";
import { getTokenView } from "@/server/token-view";
import { getViewer } from "@/server/viewer";
import { getViewerIdentity } from "@/server/viewer-identity";
import { GiverForm } from "./giver-form";

export const metadata: Metadata = { robots: { index: false } };

export default async function VersionPage({ params }: PageProps<"/j/[code]/version/[passageId]">) {
  const { code: rawCode, passageId } = await params;

  const visit = await resolveTokenVisit(rawCode, {
    scanned: false,
    suffix: `/version/${encodeURIComponent(passageId)}`,
  });
  if (visit.kind === "notFound") notFound();
  if (visit.kind === "redirect") redirect(visit.to);
  if (visit.kind === "blocked") return <BlockedNotice until={visit.until} />;
  const { code, tokenId } = visit;

  const viewer = await getViewer(tokenId, await getViewerIdentity());
  const view = await getTokenView(code);
  const passage = view?.passages.find((p) => p.id === passageId);
  if (!passage || !canAddGiverVersion(passage, viewer.givenPassageIds)) redirect(`/j/${code}`);

  return <GiverForm code={code} passageId={passage.id} />;
}
