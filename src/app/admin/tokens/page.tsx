import Link from "next/link";
import { redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { requireAdminPage } from "@/server/admin-guard";
import { listBatches } from "@/server/batches";
import { normalizeTokenCode } from "@/lib/token-code";
import { findTokenId } from "@/server/token-view";
import { BatchForm } from "./batch-form";
import { SearchForm } from "./search-form";

export const dynamic = "force-dynamic";

export default async function AdminTokensPage({ searchParams }: PageProps<"/admin/tokens">) {
  await requireAdminPage("/admin/tokens");
  const { code } = await searchParams;
  const searched = typeof code === "string" ? code : "";
  let notFound = false;
  if (searched.trim()) {
    const canonical = normalizeTokenCode(searched);
    if (canonical && (await findTokenId(canonical))) redirect(`/admin/tokens/${canonical}`);
    notFound = true;
  }
  const t = await getTranslations("admin");
  const format = await getFormatter();
  const batches = await listBatches();

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-6">
      <div className="flex flex-col gap-2">
        <SearchForm
          action="/admin/tokens"
          name="code"
          label={t("lookup.title")}
          placeholder={t("lookup.placeholder")}
          submit={t("lookup.submit")}
          hint={t("lookup.hint")}
          defaultValue={searched}
        />
        {notFound ? (
          <p role="alert" className="text-sm font-semibold text-error">
            {t("lookup.notFound")}
          </p>
        ) : null}
      </div>
      <BatchForm />
      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-[26px] font-normal">{t("batches.title")}</h2>
        {batches.length === 0 ? (
          <p className="text-ink-muted">{t("batches.empty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {batches.map((batch) => (
              <li key={batch.id}>
                <Card className="flex flex-col gap-1 p-4">
                  <strong className="text-[15px] font-semibold [overflow-wrap:anywhere]">{batch.name}</strong>
                  <span className="text-sm text-ink-muted">
                    {format.dateTime(batch.createdAt, { dateStyle: "medium" })} ·{" "}
                    {t("batches.count", { count: batch.quantity })}
                  </span>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                    <Link href={`/admin/batches/${batch.id}`} className="text-sm font-semibold text-primary underline">
                      {t("batches.open")}
                    </Link>
                    <a
                      href={`/admin/batches/${batch.id}/pdf`}
                      download
                      className="text-sm font-semibold text-primary underline"
                    >
                      {t("batches.pdf")}
                    </a>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
