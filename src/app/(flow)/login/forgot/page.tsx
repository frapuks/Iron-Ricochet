import type { Metadata } from "next";
import { FlowHeader } from "@/components/flow-header";
import { getTranslations } from "next-intl/server";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { robots: { index: false } };

export default async function ForgotPage() {
  const t = await getTranslations("auth");
  return (
    <>
      <FlowHeader backLabel={t("back")} href="/login" />
      <main className="flex flex-col gap-[22px] px-5 pt-5 pb-8">
        <ForgotForm />
      </main>
    </>
  );
}
