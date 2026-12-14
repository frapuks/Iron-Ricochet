import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { requireAdminPage } from "@/server/admin-guard";
import { searchUsers } from "@/server/admin-views";
import { SearchForm } from "../tokens/search-form";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  await requireAdminPage("/admin/users");
  const { q } = await searchParams;
  const query = typeof q === "string" ? q : "";
  const t = await getTranslations("admin.users");
  const users = await searchUsers(query);

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-4">
      <h1 className="sr-only">{t("title")}</h1>
      <SearchForm
        action="/admin/users"
        name="q"
        label={t("searchTitle")}
        placeholder={t("placeholder")}
        submit={t("submit")}
        hint={t("hint")}
        minLength={2}
        defaultValue={query}
      />
      {users.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {users.map((u) => (
            <li key={u.id}>
              <Link href={`/admin/users/${u.id}`} className="block">
                <Card className="flex flex-wrap items-center gap-2 p-4">
                  <span className="text-[15px] font-semibold [overflow-wrap:anywhere]">
                    {t("row", { pseudonym: u.pseudonym, email: u.email })}
                  </span>
                  {u.role === "ADMIN" ? (
                    <span className="rounded-full bg-ink px-3 py-0.5 text-xs font-semibold text-white">
                      {t("adminPill")}
                    </span>
                  ) : null}
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      ) : query.trim().length >= 2 ? (
        <p className="text-ink-muted">{t("none")}</p>
      ) : null}
    </div>
  );
}
