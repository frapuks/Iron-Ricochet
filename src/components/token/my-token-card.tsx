import Link from "next/link";
import { useTranslations } from "next-intl";
import { AlertControls } from "@/components/alerts/alert-controls";
import { MiniJourney } from "@/components/token/mini-journey";
import type { TokenAlerts } from "@/server/alerts";
import type { MyTokenCard } from "@/server/my-tokens";

export type CardAlerts = { initial: TokenAlerts; pushPublicKey: string | null; emailVerified: boolean; alertsOff: boolean };

export function MyTokenCardView({ card, variant, alerts }: { card: MyTokenCard; variant: "current" | "past"; alerts?: CardAlerts }) {
  const t = useTranslations("tokens");
  const current = variant === "current";
  const link = (
    <Link
      href={`/j/${card.code}`}
      prefetch={false}
      data-code={current || !alerts ? card.code : undefined}
      className={`flex items-center gap-3.5 text-ink ${
        current || !alerts
          ? `rounded-3xl bg-white p-3.5 shadow-[0_4px_20px_-2px_rgba(84,62,45,0.06)] ${current ? "border-[1.5px] border-[#E7B9AC]" : "border border-[#EFE2DC]"}`
          : ""
      }`}
    >
      <MiniJourney points={card.points} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-sm font-bold tracking-[0.08em]">{card.code}</span>
        <span className="font-serif text-[18px]">
          {current ? t("heldSince", { days: card.heldSinceDays }) : t("nowIn", { city: card.currentCity })}
        </span>
        <span className="text-[13px] text-ink-muted">
          {t("stats", { passages: card.passages, cities: card.cities })}
        </span>
        {!current && card.newPassages > 0 && (
          <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-[#FCF2EC] px-2.5 py-[3px] text-xs font-bold text-[#842410]">
            <span className="size-[7px] rounded-full bg-[#A13923]" />
            {t("newPassages", { count: card.newPassages })}
          </span>
        )}
      </div>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#57423D" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="shrink-0">
        <path d="M9 6l6 6-6 6" />
      </svg>
    </Link>
  );
  if (current || !alerts) return link;
  return (
    <div
      data-code={card.code}
      className="flex flex-col gap-3 rounded-3xl border border-[#EFE2DC] bg-white p-3.5 shadow-[0_4px_20px_-2px_rgba(84,62,45,0.06)]"
    >
      {link}
      <AlertControls
        code={card.code}
        initial={alerts.initial}
        pushPublicKey={alerts.pushPublicKey}
        emailVerified={alerts.emailVerified}
        alertsOff={alerts.alertsOff}
        variant="compact"
        reasons={false}
      />
    </div>
  );
}
