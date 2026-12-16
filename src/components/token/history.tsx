import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { nameKind, type DisplayName } from "@/lib/display-name";
import { canAddGiverVersion } from "@/lib/can-add-giver-version";
import { historyRows } from "@/lib/history-split";
import type { PassageView, StoryView } from "@/lib/token-view-types";
import { FoldedPassage, HistoryExpander, HistoryGap } from "./history-expander";
import { ReportButton } from "./report-sheet";

/** Display name of a holder; null (anonymous) is handled by the callers that need other grammar. */
export function useNameLabel() {
  const tt = useTranslations("token");
  return (name: DisplayName) => (nameKind(name) === "masked" ? tt("masked") : typeof name === "string" ? name : tt("anonymous"));
}

function StoryText({ story, className }: { story: StoryView; className: string }) {
  const t = useTranslations("token.history");
  if (story.hidden) return <p className="text-sm text-ink-muted">{t("hidden")}</p>;
  return <p lang={story.language} className={`${className} whitespace-pre-line`}>{t("quote", { text: story.text })}</p>;
}

function EditedNote({ story }: { story: StoryView }) {
  const t = useTranslations("token.history");
  const format = useFormatter();
  if (story.hidden || !story.editedAt) return null;
  const date = format.dateTime(new Date(`${story.editedAt}T00:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" });
  return <span className="block text-xs text-ink-muted">{t("editedOn", { date })}</span>;
}

function EditLink({ story, code, editableStoryIds }: { story: StoryView; code: string; editableStoryIds: string[] }) {
  const t = useTranslations("token.history");
  // Also on a story hidden by moderation: its author can still edit or delete it from there.
  if (!editableStoryIds.includes(story.id)) return null;
  return (
    <Button asChild variant="soft" size="sm" className="mt-1 h-11 self-start">
      <Link href={`/account/stories/${story.id}?next=/j/${code}`}>{t("editStory")}</Link>
    </Button>
  );
}

function PassageCard({
  passage,
  code,
  addVersionHref,
  mine,
  editableStoryIds,
  report,
}: {
  passage: PassageView;
  code: string;
  addVersionHref?: string;
  mine?: boolean;
  editableStoryIds: string[];
  report?: { loggedIn: boolean };
}) {
  const ta = useTranslations("token.addVersion");
  const t = useTranslations("token.history");
  const format = useFormatter();
  const nameLabel = useNameLabel();
  const isOrigin = passage.type === "ORIGIN";
  const date = format.dateTime(new Date(`${passage.date}T00:00:00Z`), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const story = isOrigin ? passage.originStory : passage.receiverStory;
  const reportable = (st: StoryView | null | undefined) =>
    report && !passage.disputed && st && !st.hidden ? st : null;
  const ownReportable = reportable(story);
  const giverReportable = reportable(passage.giverStory);
  const editable = story && editableStoryIds.includes(story.id);
  const onlyMasked = passage.disputed || (story?.hidden === true && !passage.giverStory);
  const tone = isOrigin
    ? "border border-sage-line bg-sage"
    : onlyMasked
      ? "bg-soft"
      : "border border-card-line bg-white shadow-[0_4px_20px_-2px_rgba(84,62,45,0.06)]";

  return (
    <article className={`flex min-w-0 flex-1 flex-col gap-2.5 rounded-3xl p-[18px] ${tone}`}>
      <div className="flex items-center gap-2">
        <span className="font-serif text-[21px]">{nameLabel(passage.receiverName)}</span>
        {mine && (
          <span className="rounded-full bg-peach px-2.5 py-[3px] text-xs font-semibold text-peach-ink">{t("you")}</span>
        )}
        {passage.disputed && (
          <span className="rounded-full bg-peach px-2.5 py-[3px] text-xs font-semibold text-peach-ink">{t("disputed")}</span>
        )}
        {isOrigin && (
          <span className="rounded-full bg-secondary px-2.5 py-[3px] text-xs font-semibold text-white">
            {t("startPoint")}
          </span>
        )}
      </div>
      <span className={`-mt-2 font-serif text-sm italic ${isOrigin ? "text-sage-ink" : "text-ink-muted"}`}>
        {date} · {passage.locationLabel}
      </span>
      {passage.disputed ? (
        <div className="flex flex-col items-start gap-1">
          <p className="text-sm text-ink-muted">{t("hidden")}</p>
          {/* A disputed passage hides its stories, but their authors can still edit or delete them. */}
          {[story, passage.giverStory].map((st) => st && <EditLink key={st.id} story={st} code={code} editableStoryIds={editableStoryIds} />)}
        </div>
      ) : story && (
        <div className="flex flex-col items-start gap-1">
          <StoryText story={story} className="text-[15px] leading-6" />
          <EditedNote story={story} />
          {(editable || ownReportable) && (
            <div className="flex w-full items-center justify-between gap-2">
              <EditLink story={story} code={code} editableStoryIds={editableStoryIds} />
              {ownReportable && report && (
                <span className="ml-auto">
                  <ReportButton
                    storyId={ownReportable.id}
                    authorRole={isOrigin ? "ORIGIN" : "RECEIVER"}
                    loggedIn={report.loggedIn}
                    tone={isOrigin ? "origin" : "default"}
                  />
                </span>
              )}
            </div>
          )}
        </div>
      )}
      {!passage.disputed && passage.giverStory && (
        <div className="rounded-2xl bg-peach px-3.5 py-3">
          <span className="text-[13px] font-semibold text-peach-ink">
            {passage.giverName === null ? t("giverNoteAnonymous") : t("giverNote", { name: nameLabel(passage.giverName) })}
          </span>
          <div className="mt-1">
            <StoryText story={passage.giverStory} className="font-serif text-[15px] leading-[23px] italic" />
            <EditedNote story={passage.giverStory} />
          </div>
          <div className="flex items-center justify-between gap-2">
            <EditLink story={passage.giverStory} code={code} editableStoryIds={editableStoryIds} />
            {giverReportable && report && (
              <span className="ml-auto">
                <ReportButton storyId={giverReportable.id} authorRole="GIVER" loggedIn={report.loggedIn} />
              </span>
            )}
          </div>
        </div>
      )}
      {addVersionHref && (
        <div className="flex flex-col gap-2.5 rounded-2xl border-[1.5px] border-dashed border-line p-3.5">
          <p className="text-sm leading-[21px] text-ink-muted">
            {passage.receiverName === null ? ta("hintAnonymous") : ta("hint", { name: nameLabel(passage.receiverName) })}
          </p>
          <Button asChild variant="soft" size="sm" className="h-11 self-start border-[1.5px] border-primary bg-white">
            <Link href={addVersionHref}>{ta("cta")}</Link>
          </Button>
        </div>
      )}
    </article>
  );
}

function TimelineItem({
  passage,
  code,
  last,
  addVersionHref,
  mine,
  editableStoryIds,
  report,
}: {
  passage: PassageView;
  code: string;
  last?: boolean;
  addVersionHref?: string;
  mine?: boolean;
  editableStoryIds: string[];
  report?: { loggedIn: boolean };
}) {
  return (
    <TimelineRow origin={passage.type === "ORIGIN"} last={last}>
      <PassageCard
        passage={passage}
        code={code}
        addVersionHref={addVersionHref}
        mine={mine}
        editableStoryIds={editableStoryIds}
        report={report}
      />
    </TimelineRow>
  );
}

/** The dot and the rail of the token history, around one card. */
export function TimelineRow({ origin, last, children }: { origin: boolean; last?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <div className="flex w-4 flex-col items-center">
        {origin ? (
          <span className="mt-[22px] size-4 rounded-full bg-secondary shadow-[0_0_0_5px_rgba(57,104,80,0.15)]" />
        ) : (
          <span className="mt-[22px] size-3 rounded-full bg-outline" />
        )}
        {!last && <span className="mt-1.5 w-0.5 flex-1 bg-line" />}
      </div>
      <div className={`flex min-w-0 flex-1 ${last ? "" : "pb-4"}`}>{children}</div>
    </div>
  );
}

export function History({
  passages,
  code,
  givenPassageIds = [],
  receivedPassageIds = [],
  editableStoryIds = [],
  report,
}: {
  passages: PassageView[];
  code: string;
  /** Passages given by this browser: those without a giver story get an « Ajouter ma version » link. */
  givenPassageIds?: string[];
  /** Passages received by this browser or account: they get the « Toi » pill. */
  receivedPassageIds?: string[];
  /** Stories written by the logged-in account: they get a « Modifier mon récit » link. */
  editableStoryIds?: string[];
  /** Set when anyone who sees a story may report it (« Signaler »). */
  report?: { loggedIn: boolean };
}) {
  const t = useTranslations("token.history");
  const versionHref = (p: PassageView) =>
    canAddGiverVersion(p, givenPassageIds)
      ? `/j/${code}/version/${p.id}`
      : undefined;
  const mine = (p: PassageView) => receivedPassageIds.includes(p.id);
  const shared = (p: PassageView) => ({ code, addVersionHref: versionHref(p), mine: mine(p), editableStoryIds, report });
  // Shown at once besides the latest and the start: the viewer's own passages (received or given,
  // where they may add or read back their version) and those holding a story they can edit.
  const actionable = passages
    .filter(
      (p) =>
        mine(p) ||
        givenPassageIds.includes(p.id) ||
        [p.originStory, p.receiverStory, p.giverStory].some((st) => st && editableStoryIds.includes(st.id)),
    )
    .map((p) => p.id);
  const rows = historyRows(passages, actionable);
  const items = rows.map((row, i) => {
    if (row.kind === "gap") return <HistoryGap key={`gap-${row.gap}`} gap={row.gap} label={t("showMore", { count: row.count })} />;
    const p = row.passage;
    const item = <TimelineItem passage={p} last={i === rows.length - 1} {...shared(p)} />;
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
