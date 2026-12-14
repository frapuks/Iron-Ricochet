import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { requireAdminPage } from "@/server/admin-guard";
import { getAdminUser } from "@/server/admin-views";
import { longDate } from "../../reports/report-date";
import { DeleteUser } from "./delete-user";

export const dynamic = "force-dynamic";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-bold uppercase tracking-wide text-ink-muted">{title}</h2>
      {children}
    </section>
  );
}

export default async function AdminUserPage({ params }: PageProps<"/admin/users/[id]">) {
  const { id } = await params;
  await requireAdminPage(`/admin/users/${id}`);
  const user = await getAdminUser(id);
  if (!user) notFound();

  const t = await getTranslations();
  const format = await getFormatter();
  const u = (key: string, values?: Record<string, string | number>) => t(`admin.users.${key}`, values);
  const line = (r: { createdAt: Date; reason: string; status: string }) =>
    u("reportLine", {
      date: longDate(format, r.createdAt),
      reason: t(`report.reasons.${r.reason}`),
      status: u(`status.${r.status}`),
    });

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-4">
      <Card className="flex flex-col gap-5">
        <header className="flex flex-col gap-1">
          <h1 className="font-serif text-[32px] font-normal [overflow-wrap:anywhere]">
            {user.pseudonym}
            {user.pseudonymMasked ? u("maskedSuffix") : ""}
          </h1>
          <p className="text-[15px] [overflow-wrap:anywhere]">{user.email}</p>
          <p className="text-sm text-ink-muted">{u("created", { date: longDate(format, user.createdAt) })}</p>
          {user.emailVerified ? null : <p className="text-sm text-ink-muted">{u("unverified")}</p>}
        </header>

        {user.tokens.length > 0 ? (
          <Section title={u("tokens")}>
            <ul className="flex flex-col gap-1">
              {user.tokens.map((tok) => (
                <li key={tok.code} className="text-[15px]">
                  <Link href={`/admin/tokens/${tok.code}`} className="font-semibold text-primary underline">
                    {tok.code}
                  </Link>
                  {tok.current ? <span className="text-ink-muted"> · {u("current")}</span> : null}
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {user.stories.length > 0 ? (
          <Section title={u("stories")}>
            <ul className="flex flex-col gap-3">
              {user.stories.map((s) => (
                <li key={s.id} className="flex flex-col gap-1 [overflow-wrap:anywhere]">
                  <span>{t("admin.reports.text", { text: s.text })}</span>
                  <span className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
                    <Link href={`/admin/tokens/${s.code}`} className="underline">
                      {s.code}
                    </Link>
                    {s.hidden ? (
                      <span className="rounded-full bg-ink px-3 py-0.5 text-xs font-semibold text-white">
                        {t("admin.tokenView.hiddenBadge")}
                      </span>
                    ) : null}
                    {s.versions > 0 ? <span>{u("storyVersions", { count: s.versions })}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {user.reportsFiled.length > 0 ? (
          <Section title={u("filed")}>
            <ul className="flex flex-col gap-1 text-sm">
              {user.reportsFiled.map((r, i) => (
                <li key={i}>{line(r)}</li>
              ))}
            </ul>
          </Section>
        ) : null}

        {user.reportsReceived.length > 0 ? (
          <Section title={u("received")}>
            <ul className="flex flex-col gap-1 text-sm">
              {user.reportsReceived.map((r, i) => (
                <li key={i}>
                  {r.status === "OPEN" ? (
                    <Link href={`/admin/reports?item=${encodeURIComponent(r.key)}`} className="text-primary underline">
                      {line(r)}
                    </Link>
                  ) : (
                    line(r)
                  )}
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {user.role === "ADMIN" ? null : <DeleteUser userId={user.id} />}
      </Card>
    </div>
  );
}
