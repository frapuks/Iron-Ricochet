"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function HistoryCollapse({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  if (open) return <>{children}</>;
  return (
    <div className="flex gap-3">
      <div className="flex w-4 flex-col items-center">
        <span className="w-0.5 flex-1 bg-line" />
      </div>
      <Button variant="soft" className="mb-4 h-12 flex-1 text-sm text-ink" onClick={() => setOpen(true)}>
        {label}
      </Button>
    </div>
  );
}
