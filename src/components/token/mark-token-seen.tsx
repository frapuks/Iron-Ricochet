"use client";

import { useEffect } from "react";
import { markTokenSeenAction } from "@/app/(main)/tokens/actions";

/** Clears the « nouveau passage » badge from the browser, so prefetches and crawlers never do. */
export function MarkTokenSeen({ code }: { code: string }) {
  useEffect(() => {
    void markTokenSeenAction(code);
  }, [code]);
  return null;
}
