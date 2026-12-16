import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/server/current-user";
import { getTokenAlerts, hasReceivedToken } from "@/server/alerts";
import { getPushPublicKey } from "@/server/push";
import { AlertControls } from "./alert-controls";

/**
 * Logged-in viewers whose account received the token (R1); renders nothing otherwise. A holder
 * matched only by this browser's key would see switches the server always refuses.
 */
export async function AlertsSection({
  code,
  tokenId,
  variant = "card",
}: {
  code: string;
  tokenId: string;
  /** `compact`: a small line of switches at the bottom of the token page. */
  variant?: "card" | "compact";
}) {
  const user = await getCurrentUser();
  if (!user || !(await hasReceivedToken(user.id, tokenId))) return null;
  const t = await getTranslations("alerts");
  const initial = await getTokenAlerts(user.id, tokenId);
  if (variant === "compact") {
    return (
      <section aria-labelledby="alerts-title" className="flex flex-col gap-2">
        <h2 id="alerts-title" className="text-[13px] font-bold tracking-[0.08em] text-ink-muted uppercase">
          {t("title")}
        </h2>
        <AlertControls
          code={code}
          initial={initial}
          pushPublicKey={getPushPublicKey()}
          emailVerified={user.emailVerified}
          variant="compact"
          alertsOff={!user.alertsEnabled}
        />
      </section>
    );
  }
  return (
    <section className="flex flex-col gap-3.5 rounded-[28px] border border-card-line bg-white p-6 shadow-[0_4px_20px_-2px_rgba(84,62,45,0.06)]">
      <h2 className="font-serif text-[22px] font-normal">{t("title")}</h2>
      <AlertControls
        code={code}
        initial={initial}
        pushPublicKey={getPushPublicKey()}
        emailVerified={user.emailVerified}
        variant="switches"
        alertsOff={!user.alertsEnabled}
      />
    </section>
  );
}
