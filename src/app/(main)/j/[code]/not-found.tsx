import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export default function TokenNotFound() {
  const t = useTranslations("token.notFound");
  return (
    <div className="flex flex-col items-center gap-3 pt-6 text-center">
      <h1 className="font-serif text-[32px] leading-10 font-normal">{t("title")}</h1>
      <p className="text-ink-muted">{t("body")}</p>
      <Button asChild size="lg" className="mt-2 w-full">
        <Link href="/scan">{t("cta")}</Link>
      </Button>
    </div>
  );
}
