import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { requireAdminPage } from "@/server/admin-guard";
import { getBatch } from "@/server/batches";

export const dynamic = "force-dynamic";

export default async function AdminBatchPage({ params }: PageProps<"/admin/batches/[id]">) {
  const { id } = await params;
  await requireAdminPage(`/admin/batches/${id}`);
  const batch = await getBatch(id);
  if (!batch) notFound();
  const t = await getTranslations("admin.batches");
  const format = await getFormatter();

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <Link href="/admin/tokens" className="flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold text-primary">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M15 6l-6 6 6 6" />
        </svg>
        {t("back")}
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="font-serif text-[32px] font-normal [overflow-wrap:anywhere]">{batch.name}</h1>
        <p className="text-sm text-ink-muted">
          {format.dateTime(batch.createdAt, { dateStyle: "medium" })} · {t("count", { count: batch.quantity })}
        </p>
        <a href={`/admin/batches/${batch.id}/pdf`} download className="mt-1 self-start text-sm font-semibold text-primary underline">
          {t("pdf")}
        </a>
      </div>
      <Card className="p-2">
        <h2 className="sr-only">{t("tokensTitle")}</h2>
        <ul className="flex flex-col">
          {batch.tokens.map((token) => (
            <li key={token.code} className="border-b border-card-line last:border-b-0">
              <Link
                href={`/admin/tokens/${token.code}`}
                className="flex min-h-14 items-center justify-between gap-3 rounded-2xl px-3 py-2 hover:bg-soft/60"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm font-bold tracking-[0.08em]">{token.code}</span>
                  <span className="text-[13px] text-ink-muted [overflow-wrap:anywhere]">
                    {token.passages === 0
                      ? t("new")
                      : t("passages", { count: token.passages, city: token.currentCity ?? "" })}
                  </span>
                </span>
                {token.status !== "ACTIVE" && (
                  <span className="shrink-0 rounded-full bg-ink px-3 py-0.5 text-xs font-semibold text-white">
                    {t(`status.${token.status}`)}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
