import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireAdminPage } from "@/server/admin-guard";

export const metadata: Metadata = {
  title: "Ricochet admin",
  robots: { index: false },
};

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdminPage("/admin/tokens");
  const t = await getTranslations("admin");
  return (
    <div className="min-h-dvh">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 bg-soft px-4 py-4 sm:px-8">
        <div className="flex items-center gap-2">
          <svg width="28" height="28" viewBox="0 0 30 30" fill="none" aria-hidden="true" className="text-primary">
            <circle cx="15" cy="15" r="13" stroke="currentColor" strokeWidth="2.2" />
            <circle cx="15" cy="15" r="7.5" stroke="currentColor" strokeWidth="2.2" strokeDasharray="3 3" />
            <circle cx="15" cy="15" r="2.5" fill="currentColor" />
          </svg>
          <span className="font-serif text-[22px] font-medium">Ricochet</span>
          <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-bold text-white">ADMIN</span>
        </div>
        <nav>
          <a
            href="/admin/tokens"
            aria-current="page"
            className="flex min-h-11 items-center rounded-[14px] bg-white px-3.5 text-[15px] font-bold text-primary"
          >
            {t("tabTokens")}
          </a>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-[640px] px-4 py-6 sm:px-8">{children}</main>
    </div>
  );
}
