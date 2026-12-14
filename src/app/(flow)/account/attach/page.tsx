import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { FlowHeader } from "@/components/flow-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { safeNext } from "@/lib/safe-next";
import { cn } from "@/lib/utils";
import { listAttachableHolders } from "@/server/accounts";
import { getCurrentUser } from "@/server/current-user";
import { getBrowserKeyHash } from "@/server/holder-session";
import { attachAction } from "./actions";

export const metadata: Metadata = { robots: { index: false } };

export default async function AttachPage({ searchParams }: PageProps<"/account/attach">) {
  const { next: rawNext } = await searchParams;
  const next = safeNext(rawNext);
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const keyHash = await getBrowserKeyHash();
  const holders = keyHash ? await listAttachableHolders(keyHash) : [];
  if (holders.length === 0) redirect(next);

  const t = await getTranslations("auth");
  const masked = (await getTranslations("token"))("masked");
  const format = await getFormatter();
  return (
    <>
      <FlowHeader backLabel={t("back")} href={next} />
      <main className="flex flex-col gap-[22px] px-5 pt-5 pb-8">
        <div className="flex flex-col gap-2.5">
          <h1 className="font-serif text-[32px] leading-10 font-normal">{t("attachTitle")}</h1>
          <p className="text-base leading-[25px] text-ink-muted">{t("attachIntro")}</p>
        </div>
        <ul className="flex flex-col gap-2 rounded-3xl border border-line bg-white p-[18px] text-sm">
          {holders.map((h) => (
            <li key={h.holderId}>
              {h.code} · {typeof h.pseudonym === "string" ? h.pseudonym : masked} · {format.dateTime(new Date(`${h.date}T12:00:00Z`), { dateStyle: "long", timeZone: "UTC" })}
            </li>
          ))}
        </ul>
        <form action={attachAction.bind(null, next)} className="flex flex-col gap-3">
          <Button type="submit" size="lg">{t("attachSubmit")}</Button>
        </form>
        <Link href={next} className={cn(buttonVariants({ variant: "soft", size: "lg" }), "text-ink")}>
          {t("attachLater")}
        </Link>
      </main>
    </>
  );
}
