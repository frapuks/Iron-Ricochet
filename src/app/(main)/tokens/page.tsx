import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/server/current-user";

export default async function Page() {
  const t = await getTranslations();
  const user = await getCurrentUser();
  return (
    <div className="flex flex-col gap-3 pt-5">
      <h1 className="font-serif text-[32px] leading-10 font-normal">{t("tokens.title")}</h1>
      {user ? (
        <p className="text-ink-muted">{t("common.comingSoon")}</p>
      ) : (
        <>
          <p className="text-base leading-[25px] text-ink-muted">{t("tokens.loggedOut")}</p>
          <div className="flex flex-col gap-3 pt-2">
            <Link href="/login?next=/tokens" className={buttonVariants({ size: "lg" })}>
              {t("tokens.login")}
            </Link>
            <Link
              href="/login?mode=signup&next=/tokens"
              className={cn(buttonVariants({ variant: "soft", size: "lg" }), "text-ink")}
            >
              {t("tokens.signup")}
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
