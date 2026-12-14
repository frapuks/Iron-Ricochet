import Link from "next/link";
import { useTranslations } from "next-intl";

export function AccountInvite({ code }: { code: string }) {
  const t = useTranslations("token");
  return (
    <Link
      href={`/login?mode=signup&next=${encodeURIComponent(`/j/${code}`)}`}
      className="flex min-h-11 items-center rounded-[20px] bg-soft px-4 py-3 text-sm font-semibold text-primary"
    >
      {t("accountInvite")}
    </Link>
  );
}
