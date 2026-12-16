"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { parseScannedText } from "@/lib/token-code";

type Status = "starting" | "scanning" | "noCamera";

export function QrReader() {
  const t = useTranslations("qr");
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<Status>("starting");
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    let cancelled = false;
    let scanner: import("qr-scanner").default | null = null;

    async function start() {
      // Plain HTTP (non secure context) has no mediaDevices at all.
      if (!video || !navigator.mediaDevices) {
        setStatus("noCamera");
        return;
      }
      try {
        const { default: QrScanner } = await import("qr-scanner");
        if (cancelled) return;
        if (!(await QrScanner.hasCamera())) {
          setStatus("noCamera");
          return;
        }
        if (cancelled) return;
        const instance = new QrScanner(
          video,
          (result) => {
            const code = parseScannedText(result.data);
            if (code) {
              instance.stop();
              router.push(`/j/${code}?scan=1`);
            } else {
              setInvalid(true);
            }
          },
          { preferredCamera: "environment", returnDetailedScanResult: true, maxScansPerSecond: 5 },
        );
        scanner = instance;
        await instance.start();
        if (cancelled) {
          instance.destroy();
          return;
        }
        setStatus("scanning");
      } catch {
        if (!cancelled) setStatus("noCamera");
      }
    }
    void start();

    return () => {
      cancelled = true;
      scanner?.destroy();
    };
  }, [router]);

  if (status === "noCamera") {
    return (
      <p role="status" className="rounded-[20px] bg-soft p-4 text-ink-muted">
        {t("noCamera")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-hidden rounded-[28px] bg-black">
        <video
          ref={videoRef}
          muted
          playsInline
          aria-label={t("videoLabel")}
          className="aspect-square w-full object-cover"
        />
      </div>
      {invalid ? (
        <p role="alert" className="text-sm text-error">
          {t("notRicochet")}
        </p>
      ) : null}
    </div>
  );
}
