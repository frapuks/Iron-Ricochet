import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requireAdminPage } from "@/server/admin-guard";
import { queueSummary } from "@/server/moderation-queue";
import { AdminNav } from "./admin-nav";

export const metadata: Metadata = {
  title: "Ricochet admin",
  robots: { index: false },
};

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdminPage("/admin/reports");
  const { count } = await queueSummary();
  const t = await getTranslations("admin.nav");
  const tAdmin = await getTranslations("admin");
  return (
    <div className="min-h-dvh">
      <header className="flex items-center gap-2 bg-soft px-4 py-4 sm:px-8">
        <svg width="28" height="28" viewBox="0 0 30 30" fill="none" aria-hidden="true" className="text-primary">
          <circle cx="15" cy="15" r="13" stroke="currentColor" strokeWidth="2.2" />
          <circle cx="15" cy="15" r="7.5" stroke="currentColor" strokeWidth="2.2" strokeDasharray="3 3" />
          <circle cx="15" cy="15" r="2.5" fill="currentColor" />
        </svg>
        <span className="font-serif text-[22px] font-medium">Ricochet</span>
        <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-bold text-white uppercase">{tAdmin("title")}</span>
        <Link
          href="/"
          className="ml-auto flex min-h-11 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-ink"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" />
          </svg>
          {t("backToApp")}
        </Link>
      </header>
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-4 py-4 sm:px-8 lg:flex-row lg:gap-8 lg:py-6">
        <AdminNav count={count} />
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
