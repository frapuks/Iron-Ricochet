import { useFormatter, useTranslations } from "next-intl";
import { HistoryCollapse } from "@/components/token/history-collapse";
import { ReportButton } from "@/components/token/report-sheet";
import { nameKind, type DisplayName } from "@/lib/display-name";
import { splitHistory } from "@/lib/history-split";
import type { MonthPassage } from "@/lib/month-view-types";

function MonthCard({ passage, loggedIn }: { passage: MonthPassage; loggedIn: boolean }) {
  const t = useTranslations("token.history");
  const tm = useTranslations("month");
  const tt = useTranslations("token");
  const format = useFormatter();
  const isOrigin = passage.type === "ORIGIN";
  const date = format.dateTime(new Date(`${passage.date}T00:00:00Z`), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const nameLabel = (name: DisplayName) =>
    nameKind(name) === "masked" ? tt("masked") : typeof name === "string" ? name : tt("anonymous");
  const startPill = isOrigin && (
    <span className="rounded-full bg-secondary px-2.5 py-[3px] text-xs font-semibold text-white">{t("startPoint")}</span>
  );
  const disputedPill = passage.disputed && (
    <span className="rounded-full bg-[#FCF2EC] px-2.5 py-[3px] text-xs font-semibold text-[#842410]">{t("disputed")}</span>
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
    ? "border border-[#CFE0D6] bg-[#EDF3F0]"
    : "border border-card-line bg-white shadow-[0_4px_20px_-2px_rgba(84,62,45,0.06)]";
  return (
    <article className={`flex min-w-0 flex-1 flex-col gap-2 rounded-3xl p-[18px] pb-1.5 ${tone}`}>
      <div className="flex items-center gap-2">
        <span className="font-serif text-xl">{nameLabel(shared.name)}</span>
        {startPill}
      </div>
      <span className={`-mt-1.5 font-serif text-sm italic ${isOrigin ? "text-[#204F3A]" : "text-ink-muted"}`}>
        {date} · {passage.city}
      </span>
      <p lang={story.language} className="text-[15px] leading-6 whitespace-pre-line">
        {t("quote", { text: story.text })}
      </p>
      {editedDate && <span className="block text-xs text-ink-muted">{t("editedOn", { date: editedDate })}</span>}
      <div className="flex justify-end">
        <ReportButton storyId={story.id} authorRole={shared.role} loggedIn={loggedIn} tone={isOrigin ? "origin" : "default"} />
      </div>
    </article>
  );
}

function Item({ passage, loggedIn, last }: { passage: MonthPassage; loggedIn: boolean; last?: boolean }) {
  const isOrigin = passage.type === "ORIGIN";
  return (
    <div className="flex gap-3">
      <div className="flex w-4 flex-col items-center">
        {isOrigin ? (
          <span className="mt-[22px] size-4 rounded-full bg-secondary shadow-[0_0_0_5px_rgba(57,104,80,0.15)]" />
        ) : (
          <span className="mt-[22px] size-3 rounded-full bg-[#8B716C]" />
        )}
        {!last && <span className="mt-1.5 w-0.5 flex-1 bg-line" />}
      </div>
      <div className={`flex min-w-0 flex-1 ${last ? "" : "pb-4"}`}>
        <MonthCard passage={passage} loggedIn={loggedIn} />
      </div>
    </div>
  );
}

export function MonthHistory({ passages, loggedIn }: { passages: MonthPassage[]; loggedIn: boolean }) {
  const t = useTranslations("token.history");
  const { recent, older, origin } = splitHistory(passages);
  return (
    <section className="flex flex-col gap-1.5">
      <h2 className="font-serif text-[28px] font-normal">{t("title")}</h2>
      <div className="h-2.5" />
      {recent.map((p) => (
        <Item key={p.id} passage={p} loggedIn={loggedIn} />
      ))}
      {older.length > 0 && (
        <HistoryCollapse label={t("showPrevious", { count: older.length })}>
          {older.map((p) => (
            <Item key={p.id} passage={p} loggedIn={loggedIn} />
          ))}
        </HistoryCollapse>
      )}
      {origin && <Item passage={origin} loggedIn={loggedIn} last />}
    </section>
  );
}
