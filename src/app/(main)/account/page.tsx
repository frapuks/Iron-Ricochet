import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/server/current-user";
import { logoutAction } from "./actions";

export default async function Page() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount");
  const t = await getTranslations("account");
  return (
    <div className="flex flex-col gap-6 pt-5">
      <h1 className="font-serif text-[32px] leading-10 font-normal">{t("title")}</h1>
      <form action={logoutAction}>
        <Button type="submit" variant="soft" size="lg" className="w-full text-ink">
          {t("logout")}
        </Button>
      </form>
    </div>
  );
}
