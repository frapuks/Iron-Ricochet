import type { Metadata } from "next";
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
  return (
    <div className="min-h-dvh">
      <header className="flex items-center gap-2 bg-soft px-4 py-4 sm:px-8">
        <svg width="28" height="28" viewBox="0 0 30 30" fill="none" aria-hidden="true" className="text-primary">
          <circle cx="15" cy="15" r="13" stroke="currentColor" strokeWidth="2.2" />
          <circle cx="15" cy="15" r="7.5" stroke="currentColor" strokeWidth="2.2" strokeDasharray="3 3" />
          <circle cx="15" cy="15" r="2.5" fill="currentColor" />
        </svg>
        <span className="font-serif text-[22px] font-medium">Ricochet</span>
        <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-bold text-white">ADMIN</span>
      </header>
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-4 py-4 sm:px-8 lg:flex-row lg:gap-8 lg:py-6">
        <AdminNav count={count} />
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
