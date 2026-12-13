import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

function ArrowIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

type Kind = "start" | "receive";

/** Primary button shown under the header. */
export function ClaimCta({ code, kind }: { code: string; kind: Kind }) {
  const t = useTranslations("token.cta");
  return (
    <Button asChild size="lg" className="mt-2 w-full shadow-[0_10px_25px_-4px_rgba(161,57,35,0.25)]">
      <Link href={`/j/${code}/claim?scan=1`}>
        {t(kind)}
        <ArrowIcon />
      </Link>
    </Button>
  );
}

/**
 * Same action, fixed above the navigation bar while scrolling. The bar's own bottom
 * padding leaves room for the raised Scanner button, which protrudes into it.
 */
export function ClaimBar({ code, kind }: { code: string; kind: Kind }) {
  const t = useTranslations("token.cta");
  return (
    <div className="fixed inset-x-0 bottom-[calc(var(--nav-h)+env(safe-area-inset-bottom))] z-10 mx-auto max-w-[480px] border-t border-[#F0E6E1] bg-linen px-5 pt-3 pb-9">
      <Button asChild size="md" className="w-full text-[15px]">
        <Link href={`/j/${code}/claim?scan=1`}>{t(kind)}</Link>
      </Button>
    </div>
  );
}
