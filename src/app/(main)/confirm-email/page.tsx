import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { sendInBackground } from "@/server/mail-queue";
import { confirmEmailChange } from "@/server/profile";

export const metadata: Metadata = { robots: { index: false }, referrer: "no-referrer" };

export default async function ConfirmEmailPage({ searchParams }: PageProps<"/confirm-email">) {
  const { token } = await searchParams;
  const t = await getTranslations("account");
  // Opening the link changes the address (R4). The token is single-use.
  const result =
    typeof token === "string" && token !== "" ? await confirmEmailChange(token) : { ok: false as const, reason: "invalid" as const };
  if (result.ok) sendInBackground(result.mails);
  const message = result.ok ? t("confirmEmail.ok") : t(`confirmEmail.${result.reason}`);
  return (
    <div className="flex flex-col gap-6 pt-5">
      <h1 className="font-serif text-[32px] leading-10 font-normal">{message}</h1>
      <Link href="/account" className={buttonVariants({ size: "lg" })}>
        {t("confirmEmail.account")}
      </Link>
    </div>
  );
}
