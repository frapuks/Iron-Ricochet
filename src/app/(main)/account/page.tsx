import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { maskEmail } from "@/lib/mask-email";
import { Button } from "@/components/ui/button";
import { isAdminUser } from "@/server/admin-guard";
import { getCurrentUser } from "@/server/current-user";
import { getPushPublicKey } from "@/server/push";
import { getTheme } from "@/server/theme";
import { getContactEmail } from "@/server/legal-facts";
import { DataSection } from "./data-section";
import { LogoutButton } from "./logout-button";
import { NotificationsSection } from "./notifications-section";
import { ProfileSection } from "./profile-section";
import { SettingsSection } from "./settings-section";

export default async function Page({ searchParams }: PageProps<"/account">) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount");
  const { saved } = await searchParams;
  const t = await getTranslations("account");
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
      <SettingsSection theme={await getTheme()} />
      <NotificationsSection pushPublicKey={getPushPublicKey()} alertsEnabled={user.alertsEnabled} />
      <LogoutButton />
      {/* Without a contact address, « Écris-nous » messages would have nowhere to go. */}
      <DataSection feedback={getContactEmail() !== null} emailVerified={user.emailVerified} />
    </div>
  );
}
