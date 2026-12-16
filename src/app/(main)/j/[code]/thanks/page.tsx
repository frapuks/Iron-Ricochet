import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AlertsSection } from "@/components/alerts/alerts-section";
import { BlockedNotice } from "@/components/token/blocked-notice";
import { Button } from "@/components/ui/button";
import { resolveTokenVisit } from "@/server/token-access";
import { getTokenView } from "@/server/token-view";
import { getViewer } from "@/server/viewer";
import { getViewerIdentity } from "@/server/viewer-identity";
import { AccountBlock } from "./account-block";

export const metadata: Metadata = { robots: { index: false } };

export default async function ThanksPage({ params, searchParams }: PageProps<"/j/[code]/thanks">) {
  const { code: rawCode } = await params;
  const { account } = await searchParams;
  const visit = await resolveTokenVisit(rawCode, { scanned: false, suffix: "/thanks" });
  if (visit.kind === "notFound") notFound();
  if (visit.kind === "redirect") redirect(visit.to);
  if (visit.kind === "blocked") return <BlockedNotice until={visit.until} />;
  const { code, tokenId } = visit;

  const identity = await getViewerIdentity();
  const viewer = await getViewer(tokenId, identity);
  if (!viewer.isCurrentHolder) redirect(`/j/${code}`);

  const view = await getTokenView(code);
  if (!view) notFound();
  const t = await getTranslations("thanks");

  return (
    <div className="flex flex-col gap-[26px] pt-10">
      <section className="flex flex-col items-center gap-3 text-center">
        <div className="flex size-24 items-center justify-center rounded-full bg-mint">
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="stroke-sage-ink">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </div>
        <h1 className="mt-2 font-serif text-[32px] leading-10 font-normal">{t("title")}</h1>
        <p className="text-base text-ink-muted">{t("ordinal", { n: view.passages.length, code })}</p>
        <Button asChild variant="soft" className="mt-1 h-12 text-[15px] text-ink">
          <Link href={`/j/${code}`}>{t("journey")}</Link>
        </Button>
      </section>

      <section className="flex flex-col gap-3 rounded-[28px] border border-card-line bg-white p-6 shadow-[0_4px_20px_-2px_rgba(84,62,45,0.06)]">
        <span className="text-xs font-bold tracking-[0.08em] text-tertiary">{t("yourTurn")}</span>
        <h2 className="font-serif text-2xl leading-8 font-normal">{t("yourTurnTitle")}</h2>
        <p className="text-sm text-ink-muted">{t("sayIntro")}</p>
        <p className="rounded-2xl bg-peach px-4 py-3.5 font-serif text-[17px] leading-[26px] italic">{t("sayQuote")}</p>
      </section>

      {identity.user !== null && <AlertsSection code={code} tokenId={tokenId} />}
      {identity.user === null && <AccountBlock code={code} focusEmail={account === "1"} />}
    </div>
  );
}
