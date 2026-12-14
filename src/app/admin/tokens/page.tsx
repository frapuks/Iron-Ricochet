import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { requireAdminPage } from "@/server/admin-guard";
import { listBatches } from "@/server/batches";
import { BatchForm } from "./batch-form";

export const dynamic = "force-dynamic";

export default async function AdminTokensPage() {
  await requireAdminPage("/admin/tokens");
  const t = await getTranslations("admin");
  const format = await getFormatter();
  const batches = await listBatches();

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-6">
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
                  <a
                    href={`/admin/batches/${batch.id}/pdf`}
                    download
                    className="mt-1 text-sm font-semibold text-primary underline"
                  >
                    {t("batches.pdf")}
                  </a>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
