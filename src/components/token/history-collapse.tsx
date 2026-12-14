"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * `timeline` (token page): the button sits on the history rail and the revealed items bring their own.
 * `cards` (token of the month page): no rail, and the revealed cards are spaced like the others.
 */
export function HistoryCollapse({
  label,
  layout = "timeline",
  children,
}: {
  label: string;
  layout?: "timeline" | "cards";
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const revealed = useRef<HTMLDivElement>(null);
  // The button disappears on click: hand focus to the content it revealed.
  useEffect(() => {
    if (open) revealed.current?.focus();
  }, [open]);
  const cards = layout === "cards";
  if (open) {
    return (
      <div tabIndex={-1} ref={revealed} className={cards ? "flex flex-col gap-3 outline-none" : "outline-none"}>
        {children}
      </div>
    );
  }
  const button = (
    <Button
      variant="soft"
      className={`h-12 text-sm text-ink ${cards ? "w-full" : "mb-4 flex-1"}`}
      aria-expanded="false"
      onClick={() => setOpen(true)}
    >
      {label}
    </Button>
  );
  if (cards) return button;
  return (
    <div className="flex gap-3">
      <div className="flex w-4 flex-col items-center">
        <span className="w-0.5 flex-1 bg-line" />
      </div>
      {button}
    </div>
  );
}
