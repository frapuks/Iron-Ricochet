import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { FlowHeader } from "@/components/flow-header";
import { buttonVariants } from "@/components/ui/button";
import { isEmailTokenValid } from "@/server/email-tokens";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { robots: { index: false }, referrer: "no-referrer" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const { token } = await searchParams;
  const raw = typeof token === "string" ? token : "";
  const t = await getTranslations("auth");
  const valid = raw !== "" && (await isEmailTokenValid(raw, "RESET_PASSWORD"));

  return (
    <>
      <FlowHeader backLabel={t("back")} href="/login" />
      <main className="flex flex-col gap-[22px] px-5 pt-5 pb-8">
        {valid ? (
          <ResetForm token={raw} />
        ) : (
          <>
            <h1 className="font-serif text-[32px] leading-10 font-normal">{t("linkExpired")}</h1>
            <Link href="/login/forgot" className={buttonVariants({ size: "lg" })}>
              {t("requestNewLink")}
            </Link>
          </>
        )}
      </main>
    </>
  );
}
