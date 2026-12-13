import { BottomNav } from "@/components/layout/bottom-nav";
import { SiteHeader } from "@/components/layout/site-header";

export default function MainLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <div className="mx-auto max-w-[480px]">
        <SiteHeader />
      </div>
      <main className="mx-auto max-w-[480px] px-5 pb-[calc(96px+env(safe-area-inset-bottom))]">
        {children}
      </main>
      <BottomNav />
    </>
  );
}
