import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DeleteAccount } from "./delete-account";
import { FeedbackButton } from "./feedback-dialog";

/**
 * « Plus d'options », folded by default: « Écris-nous », the export and the account deletion stay
 * out of the way of a stray tap. `feedback` is false while no contact address is set.
 */
export async function DataSection({ feedback, emailVerified }: { feedback: boolean; emailVerified: boolean }) {
  const t = await getTranslations("account");
  return (
    <details className="group rounded-[28px] bg-soft">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-[28px] px-[22px] outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
        <h2 className="font-serif text-[22px] font-normal">{t("more")}</h2>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-180 stroke-ink-muted">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className="flex flex-col gap-2.5 px-[22px] pt-1 pb-[22px]">
        {feedback && <FeedbackButton verified={emailVerified} className="bg-white text-ink" />}
        <a href="/api/account/export" download className={cn(buttonVariants({ variant: "soft", size: "md" }), "bg-white text-ink")}>
          {t("download")}
        </a>
        <DeleteAccount />
      </div>
    </details>
  );
}
