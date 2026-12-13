import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { verifyEmail } from "@/server/accounts";

export const metadata: Metadata = { robots: { index: false }, referrer: "no-referrer" };

export default async function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  const { token } = await searchParams;
  const t = await getTranslations("auth");
  // Opening the link confirms the address (R4). The token is single-use.
  const ok = typeof token === "string" && token !== "" && (await verifyEmail(token));
  return (
    <div className="flex flex-col gap-6 pt-5">
      <h1 className="font-serif text-[32px] leading-10 font-normal">{ok ? t("verifyOk") : t("linkExpired")}</h1>
      <Link href="/tokens" className={buttonVariants({ size: "lg" })}>
        {t("seeMyTokens")}
      </Link>
    </div>
  );
}
