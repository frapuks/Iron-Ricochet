import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { isUnsubscribeKeyShape } from "@/lib/unsubscribe-key";
import { cn } from "@/lib/utils";
import { findUnsubscribe } from "@/server/alerts";
import { StopButton } from "./stop-button";

// The key is a credential: keep it out of indexes and out of Referer headers.
export const metadata: Metadata = { robots: { index: false }, referrer: "no-referrer" };

export default async function Page({ params }: PageProps<"/unsubscribe/[key]">) {
  const { key } = await params;
  const t = await getTranslations("unsubscribe");
  // Read only: mail scanners open links, so nothing changes until the button is pressed.
  const found = isUnsubscribeKeyShape(key) ? await findUnsubscribe(key) : null;

  return (
    <div className="flex flex-col gap-4 pt-5">
      {found === null ? (
        <h1 className="font-serif text-[28px] leading-9 font-normal">{t("invalid")}</h1>
      ) : found.email ? (
        <>
          <h1 className="font-serif text-[28px] leading-9 font-normal">{t("title", { code: found.code })}</h1>
          <StopButton unsubscribeKey={key} />
        </>
      ) : (
        <h1 className="font-serif text-[28px] leading-9 font-normal">{t("done")}</h1>
      )}
      <Link href="/tokens" className={cn(buttonVariants({ variant: "soft", size: "lg" }), "text-ink")}>
        {t("tokens")}
      </Link>
    </div>
  );
}
