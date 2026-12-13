import { useTranslations } from "next-intl";
import { QrReader } from "@/components/qr-reader";
import { TokenCodeForm } from "@/components/token-code-form";

export default function Page() {
  const t = useTranslations();
  return (
    <div className="flex flex-col gap-5 pt-5">
      <h1 className="font-serif text-[32px] leading-10 font-normal">{t("scan.title")}</h1>
      <QrReader />
      <TokenCodeForm id="scan-code" />
    </div>
  );
}
