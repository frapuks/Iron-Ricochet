import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { HowItWorks } from "@/components/token/how-it-works";
import { History } from "@/components/token/history";
import { JourneyCard } from "@/components/token/journey-card";
import { TokenHeader } from "@/components/token/token-header";
import { TokenSummary } from "@/components/token/token-summary";
import { Button } from "@/components/ui/button";
import { getDeviceId } from "@/lib/device";
import { normalizeTokenCode } from "@/lib/token-code";
import { getLookupBlock, recordLookupFailure } from "@/server/lookup-limit";
import { getTokenView, tokenExists } from "@/server/token-view";

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export const metadata: Metadata = { robots: { index: false } };

export default async function TokenPage({ params, searchParams }: PageProps<"/j/[code]">) {
  const { code: rawCode } = await params;
  const { scan } = await searchParams;
  const scanned = scan === "1";

  // 1. Malformed: refused without counting and without a database query.
  const code = normalizeTokenCode(safeDecode(rawCode));
  if (!code) notFound();

  // 2. Non canonical: go to the canonical URL, keeping the scan marker.
  if (code !== rawCode) redirect(`/j/${code}${scanned ? "?scan=1" : ""}`);

  // 3. Rate limit, whether scanned or not. The proxy always issues a device cookie, so
  // "anonymous" is only a defensive fallback; cookie-less clients are not throttled here
  // (enumeration stays infeasible: 31^12 codes; table growth is bounded by the global purge).
  const deviceId = (await getDeviceId()) ?? "anonymous";
  const block = await getLookupBlock(deviceId);
  if (block.blocked) {
    const t = await getTranslations("token.blocked");
    const format = await getFormatter();
    const time = format.dateTime(block.until, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    return (
      <div className="flex flex-col items-center gap-3 pt-6 text-center">
        <h1 className="font-serif text-[32px] leading-10 font-normal">{t("title")}</h1>
        <p className="text-ink-muted">{t("body", { time })}</p>
      </div>
    );
  }

  // 4. Unknown: counted, then not found.
  // 5. Not scanned: only the existence is checked, no journey data is loaded.
  if (!scanned) {
    if (!(await tokenExists(code))) {
      await recordLookupFailure(deviceId);
      notFound();
    }
    const t = await getTranslations("token");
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

  // 6. Scanned: the journey.
  const view = await getTokenView(code);
  if (!view) {
    await recordLookupFailure(deviceId);
    notFound();
  }

  return (
    <div className="flex flex-col gap-7 pt-2">
      {view.summary ? (
        <>
          <TokenHeader code={view.code} variant="journey">
            <TokenSummary summary={view.summary} />
          </TokenHeader>
          <JourneyCard passages={view.passages} summary={view.summary} />
          <History passages={view.passages} />
        </>
      ) : (
        <TokenHeader code={view.code} variant="new" />
      )}
      <HowItWorks />
    </div>
  );
}
