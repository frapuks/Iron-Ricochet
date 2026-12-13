import * as React from "react";
import { cn } from "@/lib/utils";

function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "rounded-[28px] border border-card-line bg-white p-5 text-ink shadow-[0_4px_20px_-2px_rgba(84,62,45,0.06)]",
        className,
      )}
      {...props}
    />
  );
}

export { Card };
