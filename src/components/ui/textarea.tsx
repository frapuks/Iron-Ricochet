import * as React from "react";
import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "min-h-32 w-full rounded-2xl border-[1.5px] border-field bg-white px-4 py-3 text-base text-ink outline-none placeholder:text-ink-muted/70 focus-visible:border-primary disabled:bg-soft disabled:text-ink-muted aria-invalid:border-error",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
