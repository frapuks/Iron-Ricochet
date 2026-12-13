import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { FlowHeader } from "@/components/flow-header";
import { safeNext } from "@/lib/safe-next";
import { getCurrentUser } from "@/server/current-user";
import { AuthTabs } from "./auth-tabs";

export const metadata: Metadata = { robots: { index: false } };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { mode, next: rawNext } = await searchParams;
  const next = safeNext(rawNext);
  if (await getCurrentUser()) redirect(next);
  const t = await getTranslations("auth");
  return (
    <>
      <FlowHeader backLabel={t("back")} href={safeNext(rawNext, "/")} />
      <main className="flex flex-col gap-[22px] px-5 pt-5 pb-8">
        <AuthTabs initialMode={mode === "signup" ? "signup" : "login"} next={next} />
      </main>
    </>
  );
}
