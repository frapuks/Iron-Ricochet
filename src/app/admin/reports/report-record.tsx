import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { ReportRecord as Record_ } from "@/server/moderation-queue";
import { DecisionButtons } from "./decision-buttons";
import { longDate, queueDate } from "./report-date";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-bold uppercase tracking-wide text-ink-muted">{title}</h3>
      {children}
    </section>
  );
}

export async function ReportRecord({
  record,
  index,
  total,
  now,
  className,
}: {
  record: Record_;
  index: number;
  total: number;
  now: Date;
  className?: string;
}) {
  const t = await getTranslations();
  const format = await getFormatter();
  const r = (key: string, values?: Record<string, string | number>) => t(`admin.reports.${key}`, values);
  const { content, author, passage } = record;

  const name = author.pseudonym ?? r("nameAnonymous");
  const where = {
    date: longDate(format, passage.date),
    place: passage.locationLabel,
    code: record.token.code,
  };
  let whereLine = r("wherePassage", where);
  if (record.targetType === "STORY" && content.kind === "story") {
    const key = { ORIGIN: "whereOrigin", RECEIVER: "whereReceiver", GIVER: "whereGiver" }[content.role];
    whereLine = r(key, { ...where, name });
  }
  const isStory = record.targetType === "STORY";
  let body: string | null = null;
  if (isStory) body = content.kind === "story" ? r("text", { text: content.text }) : r("deleted");
  else if (record.targetType === "PSEUDONYM") {
    body = author.pseudonym ? r("pseudonymShown", { pseudonym: author.pseudonym }) : r("deleted");
  } else if (content.kind === "story") body = r("text", { text: content.text });
  const received = author.received;
  const receivedHidden = received.filter((x) => x.action === "HIDE" || x.action === "DELETE").length;

  return (
    <article className={cn("flex flex-col gap-4 pb-28 lg:pb-0", className)}>
      <div className="flex items-center justify-between lg:hidden">
        <Link href="/admin/reports" className="text-[15px] font-semibold text-primary underline">
          {r("back")}
        </Link>
        <span className="text-sm text-ink-muted">{r("position", { index, total })}</span>
      </div>
      <Card className="flex flex-col gap-5">
        <header className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-[26px] font-normal">{t(`report.reasons.${record.reason}`)}</h2>
            {record.hidden ? (
              <span className="rounded-full bg-ink px-3 py-0.5 text-xs font-semibold text-white">{r("hiddenAuto")}</span>
            ) : null}
          </div>
          <p className="text-sm text-ink-muted">
            {r("headCount", { count: record.count, date: queueDate(format, record.reports.at(-1)!.createdAt, now) })}
          </p>
        </header>

        <Section title={r("content")}>
          <p className="text-sm text-ink-muted [overflow-wrap:anywhere]">{whereLine}</p>
          {body ? <p className="text-[17px] [overflow-wrap:anywhere]">{body}</p> : null}
          {isStory && content.kind === "story" && content.editedAt ? (
            <p className="text-sm text-ink-muted">{r("edited", { date: longDate(format, content.editedAt) })}</p>
          ) : null}
          {isStory && content.kind === "story" && content.versions.length > 0 ? (
            <div className="flex flex-col gap-1">
              <h4 className="text-sm font-semibold">{r("versions")}</h4>
              <ul className="flex flex-col gap-1">
                {content.versions.map((v) => (
                  <li key={v.createdAt.toISOString()} className="text-sm text-ink-muted [overflow-wrap:anywhere]">
                    {longDate(format, v.createdAt)} · {v.text}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Section>

        <Section title={r("explanation")}>
          <ul className="flex flex-col gap-2">
            {record.reports.map((rep) => (
              <li key={rep.id} className="[overflow-wrap:anywhere]">
                {r("text", { text: rep.explanation })}
              </li>
            ))}
          </ul>
        </Section>

        <Section title={r("reporters")}>
          <ul className="flex flex-col gap-3">
            {record.reports.map((rep) => (
              <li key={rep.id} className="flex flex-col text-sm [overflow-wrap:anywhere]">
                <strong>{rep.reporterName ? r("account", { name: rep.reporterName }) : r("noAccount")}</strong>
                <span>{rep.email}</span>
                <span className="text-ink-muted">{r(`relation.${rep.relation}`)}</span>
                <span className="text-ink-muted">
                  {rep.history.total === 0 ? r("firstReport") : r("history", rep.history)}
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <Section title={r("author")}>
          <div className="flex flex-col gap-1 text-sm [overflow-wrap:anywhere]">
            <strong>
              {author.account
                ? author.pseudonym
                  ? r("authorAccount", { name: author.pseudonym })
                  : r("authorAnonymous")
                : author.pseudonym
                  ? r("authorPseudonym", { name: author.pseudonym })
                  : r("authorAnonymous")}
              {author.masked ? r("authorMasked") : ""}
            </strong>
            {author.account ? <span>{author.account.email}</span> : null}
            {author.links.length > 0 ? (
              <span className="text-ink-muted">{author.links.map((l) => r(`links.${l}`)).join(" · ")}</span>
            ) : null}
            <span className="text-ink-muted">{r("published", { count: author.published })}</span>
            {received.length === 0 ? (
              <span className="text-ink-muted">{r("noOtherReceived")}</span>
            ) : (
              <>
                <span className="text-ink-muted">
                  {r("received", { total: received.length, hidden: receivedHidden })}
                </span>
                <details>
                  <summary className="cursor-pointer font-semibold text-primary">{r("detail")}</summary>
                  <ul className="mt-1 flex flex-col gap-1 text-ink-muted">
                    {received.map((x, i) => (
                      <li key={i}>
                        {r("detailLine", {
                          date: longDate(format, x.createdAt),
                          reason: t(`report.reasons.${x.reason}`),
                          decision: r(`decisions.${x.action ?? x.status}`),
                        })}
                      </li>
                    ))}
                  </ul>
                </details>
              </>
            )}
            {author.disputedPassages > 0 ? (
              <span className="text-ink-muted">{r("disputed", { count: author.disputedPassages })}</span>
            ) : null}
          </div>
        </Section>

        <DecisionButtons key={record.key} reportKey={record.key} available={record.available} />
      </Card>
    </article>
  );
}
