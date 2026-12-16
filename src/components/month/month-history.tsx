import { useFormatter, useTranslations } from "next-intl";
import { TimelineRow, useNameLabel } from "@/components/token/history";
import { FoldedPassage, HistoryExpander, HistoryGap } from "@/components/token/history-expander";
import { ReportButton } from "@/components/token/report-sheet";
import { historyRows } from "@/lib/history-split";
import type { MonthPassage } from "@/lib/month-view-types";

/** `loggedIn` null: no « Signaler » (the home page block, which links to the full page). */
export function MonthCard({ passage, loggedIn }: { passage: MonthPassage; loggedIn: boolean | null }) {
  const t = useTranslations("token.history");
  const tm = useTranslations("month");
  const format = useFormatter();
  const isOrigin = passage.type === "ORIGIN";
  const date = format.dateTime(new Date(`${passage.date}T00:00:00Z`), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const nameLabel = useNameLabel();
  const startPill = isOrigin && (
    <span className="rounded-full bg-secondary px-2.5 py-[3px] text-xs font-semibold text-white">{t("startPoint")}</span>
  );
  const disputedPill = passage.disputed && (
    <span className="rounded-full bg-peach px-2.5 py-[3px] text-xs font-semibold text-peach-ink">{t("disputed")}</span>
  );
  const shared = passage.shared;

  if (!shared) {
    return (
      <article className="flex min-w-0 flex-1 flex-col gap-1 rounded-3xl bg-soft px-[18px] py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-serif text-lg">
            {isOrigin ? tm("neutralOrigin", { city: passage.city }) : tm("neutral", { city: passage.city })}
          </span>
          {startPill}
          {disputedPill}
        </div>
        <span className="font-serif text-sm text-ink-muted italic">{date}</span>
      </article>
    );
  }

  const story = shared.story;
  const editedDate =
    story.editedAt &&
    format.dateTime(new Date(`${story.editedAt}T00:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" });
  const tone = isOrigin
    ? "border border-sage-line bg-sage"
    : "border border-card-line bg-white shadow-[0_4px_20px_-2px_rgba(84,62,45,0.06)]";
  return (
    <article className={`flex min-w-0 flex-1 flex-col gap-2 rounded-3xl p-[18px] ${loggedIn !== null ? "pb-1.5" : ""} ${tone}`}>
      <div className="flex items-center gap-2">
        <span className="font-serif text-xl">{nameLabel(shared.name)}</span>
        {startPill}
      </div>
      <span className={`-mt-1.5 font-serif text-sm italic ${isOrigin ? "text-sage-ink" : "text-ink-muted"}`}>
        {date} · {passage.city}
      </span>
      <p lang={story.language} className="text-[15px] leading-6 whitespace-pre-line">
        {t("quote", { text: story.text })}
      </p>
      {editedDate && <span className="block text-xs text-ink-muted">{t("editedOn", { date: editedDate })}</span>}
      {loggedIn !== null && (
        <div className="flex justify-end">
          <ReportButton storyId={story.id} authorRole={shared.role} loggedIn={loggedIn} tone={isOrigin ? "origin" : "default"} />
        </div>
      )}
    </article>
  );
}

/** Drawn as a token page history: the rail, the latest passage and the start, the rest folded. */
export function MonthHistory({ passages, loggedIn }: { passages: MonthPassage[]; loggedIn: boolean }) {
  const t = useTranslations("token.history");
  const rows = historyRows(passages, []);
  const items = rows.map((row, i) => {
    if (row.kind === "gap") return <HistoryGap key={`gap-${row.gap}`} gap={row.gap} label={t("showMore", { count: row.count })} />;
    const p = row.passage;
    const item = (
      <TimelineRow origin={p.type === "ORIGIN"} last={i === rows.length - 1}>
        <MonthCard passage={p} loggedIn={loggedIn} />
      </TimelineRow>
    );
    return row.gap !== null ? (
      <FoldedPassage key={p.id} gap={row.gap} opensGap={row.opensGap}>
        {item}
      </FoldedPassage>
    ) : (
      <div key={p.id}>{item}</div>
    );
  });
  return (
    <section className="flex flex-col gap-1.5">
      <h2 className="font-serif text-[28px] font-normal">{t("title")}</h2>
      <div className="h-2.5" />
      {rows.some((r) => r.kind === "gap") ? <HistoryExpander collapseLabel={t("collapse")}>{items}</HistoryExpander> : items}
    </section>
  );
}
