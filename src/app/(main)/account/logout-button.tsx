"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { unsubscribeThisDevice } from "@/lib/push-client";
import { logoutAction } from "./actions";

/** Drops this browser's push subscription first: a shared device must stop receiving the account's alerts. */
export function LogoutButton() {
  const t = useTranslations("account");
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="soft"
      size="md"
      className="text-ink"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        const endpoint = await unsubscribeThisDevice().catch(() => null);
        await logoutAction(endpoint);
      }}
    >
      {t("logout")}
    </Button>
  );
}
