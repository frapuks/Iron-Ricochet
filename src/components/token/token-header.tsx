import { useTranslations } from "next-intl";

function CodePill({ code }: { code: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-soft px-4 py-2 text-sm font-semibold tracking-[0.12em] text-ink-muted">
      <svg width="14" height="14" viewBox="0 0 30 30" fill="none" aria-hidden="true">
        <circle cx="15" cy="15" r="12" strokeWidth="3" className="stroke-primary" />
        <circle cx="15" cy="15" r="4" className="fill-primary" />
      </svg>
      {code}
    </span>
  );
}

export function TokenHeader({
  code,
  variant,
  title,
  children,
}: {
  code: string;
  variant: "new" | "journey" | "plain";
  /** Overrides the default title of the variant. */
  title?: string;
  children?: React.ReactNode;
}) {
  const t = useTranslations("token");
  return (
    <section className="flex flex-col items-center gap-3 pt-2 text-center">
      {variant === "new" && (
        <span className="rounded-full bg-mint px-3.5 py-1.5 text-xs font-bold tracking-[0.06em] text-sage-ink">
          {t("newBadge")}
        </span>
      )}
      <CodePill code={code} />
      {variant === "plain" ? (
        <h1 className="sr-only">{t("plainTitle", { code })}</h1>
      ) : (
        <h1 className="mt-1 font-serif text-[32px] leading-10 font-normal">
          {title ?? (variant === "new" ? t("titleNew") : t("titleJourney"))}
        </h1>
      )}
      {children}
    </section>
  );
}
