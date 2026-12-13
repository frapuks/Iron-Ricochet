import { BottomNav } from "@/components/layout/bottom-nav";
import { SiteHeader } from "@/components/layout/site-header";

export default function MainLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <main className="px-5 pb-[calc(96px+env(safe-area-inset-bottom))]">{children}</main>
      <BottomNav />
    </>
  );
}
