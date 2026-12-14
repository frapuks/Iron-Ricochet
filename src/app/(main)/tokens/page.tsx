import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { MyTokenCardView } from "@/components/token/my-token-card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { listAttachableHolders } from "@/server/accounts";
import { getCurrentUser } from "@/server/current-user";
import { getBrowserKeyHash } from "@/server/holder-session";
import { listMyTokens } from "@/server/my-tokens";

const headingClass = "text-[13px] font-bold uppercase tracking-[0.08em] text-ink-muted";

export default async function Page() {
  const t = await getTranslations("tokens");
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="flex flex-col gap-3 pt-5">
        <h1 className="font-serif text-[32px] leading-10 font-normal">{t("title")}</h1>
        <p className="text-base leading-[25px] text-ink-muted">{t("loggedOut")}</p>
        <div className="flex flex-col gap-3 pt-2">
          <Link href="/login?next=/tokens" className={buttonVariants({ size: "lg" })}>
            {t("login")}
          </Link>
          <Link
            href="/login?mode=signup&next=/tokens"
            className={cn(buttonVariants({ variant: "soft", size: "lg" }), "text-ink")}
          >
            {t("signup")}
          </Link>
        </div>
      </div>
    );
  }

  const keyHash = await getBrowserKeyHash();
  const [{ current, past }, attachable] = await Promise.all([
    listMyTokens(user.id),
    keyHash ? listAttachableHolders(keyHash) : Promise.resolve([]),
  ]);

  return (
    <div className="flex flex-col gap-3.5 pt-5">
      <h1 className="mb-2 font-serif text-[32px] leading-10 font-normal">{t("title")}</h1>
      {attachable.length > 0 && (
        <div className="flex flex-col gap-1 rounded-[20px] bg-soft p-4 text-sm leading-[22px] text-ink-muted">
          <p>{t("attachBanner", { count: attachable.length })}</p>
          <Link href="/account/attach?next=/tokens" className="font-semibold text-primary underline">
            {t("attachLink")}
          </Link>
        </div>
      )}
      {current.length === 0 && past.length === 0 && (
        <p className="text-base leading-[25px] text-ink-muted">{t("empty")}</p>
      )}
      {current.length > 0 && (
        <>
          <h2 className={headingClass}>{t("currentHeading")}</h2>
          {current.map((c) => (
            <MyTokenCardView key={c.code} card={c} variant="current" />
          ))}
        </>
      )}
      {past.length > 0 && (
        <>
          <h2 className={cn(headingClass, current.length > 0 && "mt-4")}>{t("pastHeading")}</h2>
          {past.map((c) => (
            <MyTokenCardView key={c.code} card={c} variant="past" />
          ))}
        </>
      )}
    </div>
  );
}
