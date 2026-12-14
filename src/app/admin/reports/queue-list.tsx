import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";
import type { QueueItem } from "@/server/moderation-queue";
import { queueDate } from "./report-date";

export async function QueueList({
  items,
  selected,
  requested,
  now,
  className,
}: {
  items: QueueItem[];
  selected: string | null;
  requested: boolean;
  now: Date;
  className?: string;
}) {
  const t = await getTranslations();
  const format = await getFormatter();
  return (
    <section aria-label={t("admin.reports.list")} className={cn("flex flex-col gap-3", className)}>
      <h2 className="font-serif text-[26px] font-normal">{t("admin.reports.title")}</h2>
      {items.length === 0 ? (
        <p className="text-ink-muted">{t("admin.reports.empty")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => {
            const isSelected = item.key === selected;
            return (
              <li key={item.key}>
                <Link
                  href={`/admin/reports?item=${encodeURIComponent(item.key)}`}
                  aria-current={isSelected && requested ? "true" : undefined}
                  className={cn(
                    "flex flex-col gap-1.5 rounded-[24px] border-2 border-card-line bg-white p-4 text-ink",
                    isSelected && "lg:border-primary",
                  )}
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <strong className="text-[15px] font-bold">{t(`report.reasons.${item.reason}`)}</strong>
                    {item.hidden ? (
                      <span className="rounded-full bg-ink px-2.5 py-0.5 text-xs font-semibold text-white">
                        {t("admin.reports.hidden")}
                      </span>
                    ) : null}
                    <span className="ml-auto text-sm text-ink-muted">{queueDate(format, item.firstAt, now)}</span>
                  </span>
                  <span className="text-[15px] [overflow-wrap:anywhere]">
                    {item.excerpt.kind === "story"
                      ? t("admin.reports.excerptStory", { text: item.excerpt.text })
                      : item.excerpt.kind === "pseudonym"
                        ? t("admin.reports.excerptPseudonym", { text: item.excerpt.text })
                        : t("admin.reports.deleted")}
                  </span>
                  <span className="text-sm text-ink-muted">
                    {t("admin.reports.meta", { code: item.tokenCode, count: item.count })}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
