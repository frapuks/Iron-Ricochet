"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export function HistoryCollapse({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const revealed = useRef<HTMLDivElement>(null);
  // The button disappears on click: hand focus to the content it revealed.
  useEffect(() => {
    if (open) revealed.current?.focus();
  }, [open]);
  if (open) {
    return (
      <div tabIndex={-1} ref={revealed} className="outline-none">
        {children}
      </div>
    );
  }
  return (
    <div className="flex gap-3">
      <div className="flex w-4 flex-col items-center">
        <span className="w-0.5 flex-1 bg-line" />
      </div>
      <Button variant="soft" className="mb-4 h-12 flex-1 text-sm text-ink" aria-expanded="false" onClick={() => setOpen(true)}>
        {label}
      </Button>
    </div>
  );
}
