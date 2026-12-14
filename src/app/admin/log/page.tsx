import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { requireAdminPage } from "@/server/admin-guard";
import { listDecisions } from "@/server/admin-views";

export const dynamic = "force-dynamic";

export default async function AdminLogPage({ searchParams }: PageProps<"/admin/log">) {
  await requireAdminPage("/admin/log");
  const { page: rawPage } = await searchParams;
  const page = typeof rawPage === "string" && /^\d{1,6}$/.test(rawPage) ? Number(rawPage) : 1;
  const t = await getTranslations("admin.log");
  const format = await getFormatter();
  const { rows, hasMore } = await listDecisions(page);

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-4">
      <h1 className="font-serif text-[32px] font-normal">{t("title")}</h1>
      {rows.length === 0 ? (
        <p className="text-ink-muted">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => {
            const details = [
              r.tokenCode ? t("token", { code: r.tokenCode }) : null,
              r.subjectName,
              r.reportCount > 0 ? t("reportCount", { count: r.reportCount }) : null,
            ].filter(Boolean);
            return (
              <li key={r.id}>
                <Card className="flex flex-col gap-1 p-4 [overflow-wrap:anywhere]">
                  <strong className="text-[15px]">
                    {t("head", {
                      date: format.dateTime(r.createdAt, { dateStyle: "medium", timeStyle: "short" }),
                      admin: r.adminName,
                      action: t(`actions.${r.action}`),
                    })}
                  </strong>
                  {details.length > 0 ? <span className="text-sm">{details.join(" · ")}</span> : null}
                  {r.comment ? <em className="text-sm text-ink-muted">{r.comment}</em> : null}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      {hasMore ? (
        <Link href={`/admin/log?page=${page + 1}`} className="text-[15px] font-semibold text-primary underline">
          {t("older")}
        </Link>
      ) : null}
    </div>
  );
}
