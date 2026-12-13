"use client";

import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cn } from "@/lib/utils";

function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "inline-flex h-11 items-center bg-transparent outline-none focus-visible:[&>span]:ring-2 focus-visible:[&>span]:ring-primary focus-visible:[&>span]:ring-offset-2",
        className,
      )}
      {...props}
    >
      <span className="inline-flex h-8 w-[52px] items-center rounded-full bg-[#857470] p-1 transition-colors [[data-state=checked]>&]:bg-primary [[data-disabled]>&]:bg-[#E2D8D3]">
        <SwitchPrimitive.Thumb className="block size-6 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-5" />
      </span>
    </SwitchPrimitive.Root>
  );
}

export { Switch };
