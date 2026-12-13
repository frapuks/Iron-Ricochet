import * as React from "react";
import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      className={cn(
        "h-[52px] w-full rounded-2xl border-[1.5px] border-field bg-white px-4 text-base text-ink outline-none placeholder:text-ink-muted/70 focus-visible:border-primary disabled:bg-soft disabled:text-ink-muted aria-invalid:border-error",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
