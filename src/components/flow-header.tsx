import Link from "next/link";
import { Logo } from "@/components/layout/logo";

const arrow = (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M15 6l-6 6 6 6" />
  </svg>
);

const backClass = "flex size-11 items-center justify-center rounded-full text-ink hover:bg-soft";

/** Top bar of the input screens: a back arrow (link or button) and the token code, or the logo when there is none. */
export function FlowHeader({
  code,
  backLabel,
  href,
  onBack,
}: {
  code?: string;
  backLabel: string;
  href?: string;
  onBack?: () => void;
}) {
  return (
    <header className="flex items-center gap-2 px-3 pt-3 pb-1">
      {href ? (
        <Link href={href} aria-label={backLabel} className={backClass}>
          {arrow}
        </Link>
      ) : (
        <button type="button" onClick={onBack} aria-label={backLabel} className={backClass}>
          {arrow}
        </button>
      )}
      {code ? (
        <span className="inline-flex items-center rounded-full bg-soft px-3.5 py-1.5 text-[13px] font-semibold tracking-[0.1em] text-ink-muted">
          {code}
        </span>
      ) : (
        <Logo />
      )}
    </header>
  );
}
