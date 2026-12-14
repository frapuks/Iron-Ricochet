import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { FlowHeader } from "@/components/flow-header";
import { getCurrentUser } from "@/server/current-user";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { robots: { index: false } };

export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount%2Fpassword");
  const t = await getTranslations("account");
  return (
    <>
      <FlowHeader backLabel={t("back")} href="/account" />
      <main className="flex flex-col gap-[22px] px-5 pt-5 pb-8">
        <PasswordForm />
      </main>
    </>
  );
}
