"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { unsubscribeThisDevice } from "@/lib/push-client";
import { logoutAction } from "./actions";

/**
 * A plain form, so logging out works without JavaScript. With JavaScript, it first drops this browser's
 * push subscription: a shared device must stop receiving the account's alerts.
 */
export function LogoutButton() {
  const t = useTranslations("account");
  const [pending, setPending] = useState(false);
  return (
    <form
      action={logoutAction}
      className="contents"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        try {
          const endpoint = await unsubscribeThisDevice().catch(() => null);
          await logoutAction(endpoint);
        } catch {
          // The button comes back so the person can try again.
        } finally {
          setPending(false);
        }
      }}
    >
      <Button type="submit" variant="soft" size="md" className="text-ink" disabled={pending}>
        {t("logout")}
      </Button>
    </form>
  );
}
