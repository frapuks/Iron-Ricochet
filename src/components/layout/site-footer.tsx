import Link from "next/link";
import { useTranslations } from "next-intl";
import type { Theme } from "@/lib/theme";
import { LanguageSwitcher } from "./language-switcher";
import { ThemeSwitcher } from "./theme-switcher";

const LINK_CLASS = "inline-flex min-h-11 items-center px-1 text-[13px] text-ink-muted underline underline-offset-2";

export function SiteFooter({ contactEmail, theme = "system" }: { contactEmail: string | null; theme?: Theme }) {
  const t = useTranslations();
  return (
    <footer className="flex flex-col items-center gap-3 pt-2 text-center">
      <p className="font-serif text-xl text-ink-muted italic">{t("home.tagline")}</p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <LanguageSwitcher />
        <ThemeSwitcher initial={theme} />
      </div>
      <div className="flex flex-wrap justify-center gap-x-2">
        <Link href="/legal" className={LINK_CLASS}>{t("footer.legal")}</Link>
        <Link href="/privacy" className={LINK_CLASS}>{t("footer.privacy")}</Link>
        {contactEmail && (
          <a href={`mailto:${contactEmail}`} className={LINK_CLASS}>{t("footer.contact")}</a>
        )}
      </div>
    </footer>
  );
}
