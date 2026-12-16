import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { getAdminTokenView, type AdminHolder } from "@/server/admin-views";
import { requireAdminPage } from "@/server/admin-guard";
import { normalizeTokenCode } from "@/lib/token-code";
import { longDate } from "../../reports/report-date";
import { DirectButton } from "./direct-button";

export const dynamic = "force-dynamic";

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function Holder({
  holder,
  label,
  v,
}: {
  holder: AdminHolder;
  label: "receivedBy" | "givenBy";
  v: (key: string, values?: Record<string, string | number>) => string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-[15px] [overflow-wrap:anywhere]">
        <strong>{v(label, { name: holder.pseudonym ?? v("anonymous") })}</strong>
        {holder.account ? (
          <span className="text-ink-muted">
            {" "}
            {v("account")}{" "}
            <Link href={`/admin/users/${holder.account.id}`} className="underline">
              {holder.account.email}
            </Link>
          </span>
        ) : null}
      </p>
      {holder.masked ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-ink px-3 py-0.5 text-xs font-semibold text-white">{v("masked")}</span>
          <DirectButton
            action="RESTORE"
            targetType="PSEUDONYM"
            targetId={holder.id}
            label={v("restorePseudonym")}
          />
        </div>
      ) : null}
    </div>
  );
}

export default async function AdminTokenPage({ params }: PageProps<"/admin/tokens/[code]">) {
  const { code: raw } = await params;
  await requireAdminPage(`/admin/tokens/${raw}`);
  const code = normalizeTokenCode(safeDecode(raw));
  const view = code ? await getAdminTokenView(code) : null;
  if (!view) notFound();

  const t = await getTranslations("admin");
  const format = await getFormatter();
  const v = (key: string, values?: Record<string, string | number>) => t(`tokenView.${key}`, values);

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-[32px] font-normal [overflow-wrap:anywhere]">{view.code}</h1>
        <Link href={`/j/${view.code}`} className="flex min-h-11 items-center text-sm font-semibold text-primary underline">
          {v("openJourney")}
        </Link>
      </div>
      {view.passages.map((p) => (
        <Card key={p.id} className="flex flex-col gap-4">
          <h2 className="text-[17px] font-bold [overflow-wrap:anywhere]">
            {v("place", { date: longDate(format, p.date), place: p.locationLabel })}
          </h2>
          {p.disputed ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-ink px-3 py-0.5 text-xs font-semibold text-white">{v("disputed")}</span>
              <DirectButton action="RESTORE" targetType="PASSAGE" targetId={p.id} label={v("restore")} />
            </div>
          ) : null}
          <Holder holder={p.receiver} label="receivedBy" v={v} />
          {p.giver ? <Holder holder={p.giver} label="givenBy" v={v} /> : null}
          {p.stories.map((s) => (
            <div key={s.id} className="flex flex-col gap-2 rounded-[20px] bg-soft p-4">
              <div className="flex flex-wrap items-center gap-2">
                {s.hidden ? (
                  <span className="rounded-full bg-ink px-3 py-0.5 text-xs font-semibold text-white">
                    {v("hiddenBadge")}
                  </span>
                ) : null}
                <DirectButton
                  action={s.hidden ? "RESTORE" : "HIDE"}
                  targetType="STORY"
                  targetId={s.id}
                  label={s.hidden ? v("restore") : v("hide")}
                  variant={s.hidden ? "soft" : "primary"}
                />
              </div>
              <p className="text-[17px] [overflow-wrap:anywhere]">{t("reports.text", { text: s.text })}</p>
              {s.editedAt ? (
                <p className="text-sm text-ink-muted">{v("edited", { date: longDate(format, s.editedAt) })}</p>
              ) : null}
              {s.versions.length > 0 ? (
                <div className="flex flex-col gap-1">
                  <h3 className="text-sm font-semibold">{v("versions")}</h3>
                  <ul className="flex flex-col gap-1">
                    {s.versions.map((ver) => (
                      <li key={ver.createdAt.toISOString()} className="text-sm text-ink-muted [overflow-wrap:anywhere]">
                        {longDate(format, ver.createdAt)} · {ver.text}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {s.openReportKey ? (
                <Link
                  href={`/admin/reports?item=${encodeURIComponent(s.openReportKey)}`}
                  className="text-sm font-semibold text-primary underline"
                >
                  {v("seeReport")}
                </Link>
              ) : null}
            </div>
          ))}
        </Card>
      ))}
    </div>
  );
}
