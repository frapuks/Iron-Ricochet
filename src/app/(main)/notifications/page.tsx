import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/server/current-user";
import { hasUnreadNotifications, listNotifications } from "@/server/notifications";
import { NotificationList, NotificationsTitle } from "./notification-list";

export default async function Page() {
  const t = await getTranslations("notifications");
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="flex flex-col gap-3 pt-5">
        <h1 className="font-serif text-[32px] leading-10 font-normal">{t("title")}</h1>
        <p className="text-base leading-[25px] text-ink-muted">{t("loggedOut")}</p>
        <div className="flex flex-col gap-3 pt-2">
          <Link href="/login?next=/notifications" className={buttonVariants({ size: "lg" })}>
            {t("login")}
          </Link>
          <Link
            href="/login?mode=signup&next=/notifications"
            className={cn(buttonVariants({ variant: "soft", size: "lg" }), "text-ink")}
          >
            {t("signup")}
          </Link>
        </div>
      </div>
    );
  }

  const [items, hasUnread] = await Promise.all([listNotifications(user.id), hasUnreadNotifications(user.id)]);
  return (
    <div className="flex flex-col gap-2.5 pt-5">
      <NotificationsTitle hasUnread={hasUnread} />
      {items.length === 0 ? (
        <p className="text-base leading-[25px] text-ink-muted">{t("empty")}</p>
      ) : (
        <NotificationList items={items} now={new Date()} />
      )}
    </div>
  );
}
