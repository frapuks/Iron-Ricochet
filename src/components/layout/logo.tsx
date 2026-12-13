import Link from "next/link";
import { useTranslations } from "next-intl";

export function Logo() {
  const t = useTranslations("header");
  return (
    <Link href="/" aria-label={t("home")} className="flex items-center gap-2 text-primary">
      <svg width="30" height="30" viewBox="0 0 30 30" fill="none" aria-hidden="true">
        <circle cx="15" cy="15" r="13" stroke="currentColor" strokeWidth="2.2" />
        <circle cx="15" cy="15" r="7.5" stroke="currentColor" strokeWidth="2.2" strokeDasharray="3 3" />
        <circle cx="15" cy="15" r="2.5" fill="currentColor" />
      </svg>
      <span className="font-serif text-[24px] font-medium text-ink">Ricochet</span>
    </Link>
  );
}
