import { BottomNav } from "@/components/layout/bottom-nav";
import { SiteHeader } from "@/components/layout/site-header";
import { getCurrentUser } from "@/server/current-user";
import { hasUnreadNotifications } from "@/server/notifications";

export default async function MainLayout({ children }: LayoutProps<"/">) {
  const user = await getCurrentUser();
  const hasUnread = user ? await hasUnreadNotifications(user.id) : false;
  return (
    <>
      <div className="mx-auto max-w-[480px]">
        <SiteHeader />
      </div>
      <main className="mx-auto max-w-[480px] px-5 pb-[calc(96px+env(safe-area-inset-bottom))]">
        {children}
      </main>
      <BottomNav hasUnread={hasUnread} />
    </>
  );
}
