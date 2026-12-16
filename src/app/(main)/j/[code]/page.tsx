import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AlertsSection } from "@/components/alerts/alerts-section";
import { HowItWorks } from "@/components/how-it-works";
import { BlockedNotice } from "@/components/token/blocked-notice";
import { ClaimCta } from "@/components/token/claim-cta";
import { AccountInvite } from "@/components/token/account-invite";
import { History } from "@/components/token/history";
import { JourneyCard } from "@/components/token/journey-card";
import { MarkTokenSeen } from "@/components/token/mark-token-seen";
import { TokenHeader } from "@/components/token/token-header";
import { TokenSummary } from "@/components/token/token-summary";
import { TurnReminder } from "@/components/token/turn-reminder";
import { Button } from "@/components/ui/button";
import { tokenPageState } from "@/lib/token-page-state";
import { isAdminUser } from "@/server/admin-guard";
import { getCurrentUser } from "@/server/current-user";
import { resolveTokenVisit } from "@/server/token-access";
import { getTokenView } from "@/server/token-view";
import { getViewer } from "@/server/viewer";
import { getViewerIdentity } from "@/server/viewer-identity";

export const metadata: Metadata = { robots: { index: false } };

export default async function TokenPage({ params, searchParams }: PageProps<"/j/[code]">) {
  const { code: rawCode } = await params;
  const { scan } = await searchParams;
  const scanned = scan === "1";

  const visit = await resolveTokenVisit(rawCode, { scanned });
  if (visit.kind === "notFound") notFound();
  if (visit.kind === "redirect") redirect(visit.to);
  if (visit.kind === "blocked") return <BlockedNotice until={visit.until} />;
  const { code, tokenId } = visit;

  const t = await getTranslations("token");
  const identity = await getViewerIdentity();
  const viewer = await getViewer(tokenId, identity);
  const loggedIn = identity.user !== null;
  const admin = isAdminUser(await getCurrentUser());

  // Strangers without the scan marker only get the code: no journey data is loaded.
  if (!scanned && !viewer.isCurrentHolder && !viewer.isFormerHolder && !admin) {
    return (
      <div className="flex flex-col gap-7 pt-2">
        <TokenHeader code={code} variant="plain">
          <p className="text-base text-ink-muted">{t("scanPrompt")}</p>
          <Button asChild size="lg" className="mt-2 w-full">
            <Link href="/scan">{t("scanCta")}</Link>
          </Button>
        </TokenHeader>
      </div>
    );
  }

  const view = await getTokenView(code);
  if (!view) notFound();

  const state = tokenPageState({ scanned, hasPassages: view.summary !== null, viewer, admin });
  const showCta = state === "neuf" || state === "scan";
  const marksSeen = identity.user !== null && (state === "actuel" || state === "ancien");
  // AlertsSection also checks that the account itself received the token.
  const showAlerts = identity.user !== null && (state === "actuel" || state === "ancien");

  return (
    <div className="flex flex-col gap-7 pt-2">
      {marksSeen ? <MarkTokenSeen code={code} /> : null}
      {view.summary ? (
        <>
          <JourneyCard passages={view.passages} summary={view.summary} titled={false} />
          <TokenHeader
            code={view.code}
            variant="journey"
            title={
              state === "actuel" ? t("titleActual") : state === "ancien" ? t("titleFormer") : undefined
            }
          >
            <TokenSummary summary={view.summary} showHolder={state === "scan" || state === "ancien" || state === "admin"} />
            {state === "scan" && <ClaimCta code={view.code} kind="receive" />}
            {/* Also for an admin who held this token, and who then sees it as a holder. */}
            {admin && <AdminLink code={view.code} />}
          </TokenHeader>
          {/* A former holder keeps access to the journey: for them the visit is not one-time. */}
          {state === "scan" && !viewer.isFormerHolder && (
            <div className="flex gap-3 rounded-[20px] bg-soft p-4">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="mt-0.5 shrink-0 stroke-primary">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 11v5M12 8h.01" />
              </svg>
              <p className="text-sm leading-[22px] text-ink-muted">{t("scanBanner")}</p>
            </div>
          )}
          <History
            passages={view.passages}
            code={view.code}
            givenPassageIds={state === "ancien" ? viewer.givenPassageIds : []}
            receivedPassageIds={viewer.receivedPassageIds}
            editableStoryIds={state === "actuel" || state === "ancien" ? viewer.editableStoryIds : []}
            report={{ loggedIn }}
          />
          {state === "actuel" && <TurnReminder />}
          {(state === "actuel" || state === "ancien") && !loggedIn && <AccountInvite code={view.code} />}
          {showAlerts && <AlertsSection code={view.code} tokenId={tokenId} variant="compact" />}
        </>
      ) : (
        <TokenHeader code={view.code} variant="new">
          <p className="text-base leading-[26px] text-ink-muted">{t("newIntro")}</p>
          {state === "admin" ? <AdminLink code={view.code} /> : <ClaimCta code={view.code} kind="start" />}
        </TokenHeader>
      )}
      {showCta && <HowItWorks />}
      {/* The same button again once the journey is read; a new token's short page keeps only the top one. */}
      {state === "scan" && <ClaimCta code={view.code} kind="receive" />}
    </div>
  );
}

async function AdminLink({ code }: { code: string }) {
  const t = await getTranslations("token");
  return (
    <Button asChild variant="soft" size="sm" className="mt-1 h-11 text-ink">
      <Link href={`/admin/tokens/${code}`}>{t("adminLink")}</Link>
    </Button>
  );
}
