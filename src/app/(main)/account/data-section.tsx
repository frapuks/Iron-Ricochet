import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DeleteAccount } from "./delete-account";
import { LogoutButton } from "./logout-button";

export async function DataSection() {
  const t = await getTranslations("account");
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="mb-1 font-serif text-[22px] font-normal">{t("data")}</h2>
      <a href="/api/account/export" download className={cn(buttonVariants({ variant: "soft", size: "md" }), "text-ink")}>
        {t("download")}
      </a>
      <LogoutButton />
      <DeleteAccount />
    </section>
  );
}
