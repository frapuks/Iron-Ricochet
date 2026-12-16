import Link from "next/link";
import { redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { maskEmail } from "@/lib/mask-email";
import { Button } from "@/components/ui/button";
import { isAdminUser } from "@/server/admin-guard";
import { getCurrentUser } from "@/server/current-user";
import { getPushPublicKey } from "@/server/push";
import { listMyStories } from "@/server/stories";
import { DataSection } from "./data-section";
import { NotificationsSection } from "./notifications-section";
import { ProfileSection } from "./profile-section";
import { SettingsSection } from "./settings-section";
import { StoriesSection } from "./stories-section";

export default async function Page({ searchParams }: PageProps<"/account">) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount");
  const { saved } = await searchParams;
  const t = await getTranslations("account");
  const format = await getFormatter();
  const stories = (await listMyStories(user.id)).map((s) => ({
    id: s.id,
    hidden: s.hidden,
    text: s.text,
    meta: `${format.dateTime(new Date(`${s.date}T00:00:00Z`), {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    })} · ${s.locationLabel} · ${s.code}`,
  }));
  return (
    <div className="flex flex-col gap-7 pt-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-serif text-[32px] leading-10 font-normal">{t("title")}</h1>
        {isAdminUser(user) && (
          <Button asChild variant="soft" size="sm" className="h-11 text-ink">
            <Link href="/admin">{t("admin")}</Link>
          </Button>
        )}
      </div>
      <ProfileSection
        pseudonym={user.pseudonymMasked ? "" : user.pseudonym}
        masked={user.pseudonymMasked}
        maskedEmail={maskEmail(user.email)}
        emailVerified={user.emailVerified}
        passwordChanged={saved === "password"}
      />
      <SettingsSection />
      <StoriesSection stories={stories} />
      <NotificationsSection pushPublicKey={getPushPublicKey()} />
      <DataSection />
    </div>
  );
}
