import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { canAddGiverVersion } from "@/lib/can-add-giver-version";
import { splitHistory } from "@/lib/history-split";
import type { PassageView, StoryView } from "@/lib/token-view-types";
import { HistoryCollapse } from "./history-collapse";

function StoryText({ story, className }: { story: StoryView; className: string }) {
  const t = useTranslations("token.history");
  if (story.hidden) return <p className="text-sm text-ink-muted">{t("hidden")}</p>;
  return <p lang={story.language} className={`${className} whitespace-pre-line`}>{t("quote", { text: story.text })}</p>;
}

function PassageCard({
  passage,
  addVersionHref,
  mine,
}: {
  passage: PassageView;
  addVersionHref?: string;
  mine?: boolean;
}) {
  const ta = useTranslations("token.addVersion");
  const t = useTranslations("token.history");
  const format = useFormatter();
  const isOrigin = passage.type === "ORIGIN";
  const date = format.dateTime(new Date(`${passage.date}T00:00:00Z`), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const story = isOrigin ? passage.originStory : passage.receiverStory;
  const onlyMasked = story?.hidden === true && !passage.giverStory;
  const tone = isOrigin
    ? "border border-[#CFE0D6] bg-[#EDF3F0]"
    : onlyMasked
      ? "bg-soft"
      : "border border-card-line bg-white shadow-[0_4px_20px_-2px_rgba(84,62,45,0.06)]";

  return (
    <article className={`flex min-w-0 flex-1 flex-col gap-2.5 rounded-3xl p-[18px] ${tone}`}>
      <div className="flex items-center gap-2">
        <span className="font-serif text-[21px]">{passage.receiverName}</span>
        {mine && (
          <span className="rounded-full bg-[#FCF2EC] px-2.5 py-[3px] text-xs font-semibold text-[#842410]">{t("you")}</span>
        )}
        {isOrigin && (
          <span className="rounded-full bg-secondary px-2.5 py-[3px] text-xs font-semibold text-white">
            {t("startPoint")}
          </span>
        )}
      </div>
      <span className={`-mt-2 font-serif text-sm italic ${isOrigin ? "text-[#204F3A]" : "text-ink-muted"}`}>
        {date} · {passage.locationLabel}
      </span>
      {story && <StoryText story={story} className="text-[15px] leading-6" />}
      {passage.giverStory && (
        <div className="rounded-2xl bg-[#FCF2EC] px-3.5 py-3">
          <span className="text-[13px] font-semibold text-[#842410]">
            {t("giverNote", { name: passage.giverName ?? "" })}
          </span>
          <div className="mt-1">
            <StoryText story={passage.giverStory} className="font-serif text-[15px] leading-[23px] italic" />
          </div>
        </div>
      )}
      {addVersionHref && (
        <div className="flex flex-col gap-2.5 rounded-2xl border-[1.5px] border-dashed border-[#DEC0B9] p-3.5">
          <p className="text-sm leading-[21px] text-ink-muted">{ta("hint", { name: passage.receiverName })}</p>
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
  last,
  addVersionHref,
  mine,
}: {
  passage: PassageView;
  last?: boolean;
  addVersionHref?: string;
  mine?: boolean;
}) {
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
        <PassageCard passage={passage} addVersionHref={addVersionHref} mine={mine} />
      </div>
    </div>
  );
}

export function History({
  passages,
  code,
  givenPassageIds = [],
  receivedPassageIds = [],
}: {
  passages: PassageView[];
  code: string;
  /** Passages given by this browser: those without a giver story get an « Ajouter ma version » link. */
  givenPassageIds?: string[];
  /** Passages received by this browser or account: they get the « Toi » pill. */
  receivedPassageIds?: string[];
}) {
  const t = useTranslations("token.history");
  const versionHref = (p: PassageView) =>
    canAddGiverVersion(p, givenPassageIds)
      ? `/j/${code}/version/${p.id}`
      : undefined;
  const mine = (p: PassageView) => receivedPassageIds.includes(p.id);
  const { recent, older, origin } = splitHistory(passages);
  return (
    <section className="flex flex-col gap-1.5">
      <h2 className="font-serif text-[28px] font-normal">{t("title")}</h2>
      <div className="h-2.5" />
      {recent.map((p) => (
        <TimelineItem key={p.id} passage={p} addVersionHref={versionHref(p)} mine={mine(p)} />
      ))}
      {older.length > 0 && (
        <HistoryCollapse label={t("showPrevious", { count: older.length })}>
          {older.map((p) => (
            <TimelineItem key={p.id} passage={p} addVersionHref={versionHref(p)} mine={mine(p)} />
          ))}
        </HistoryCollapse>
      )}
      {origin && <TimelineItem passage={origin} last addVersionHref={versionHref(origin)} mine={mine(origin)} />}
    </section>
  );
}
