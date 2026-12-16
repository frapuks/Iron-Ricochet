"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type Expander = {
  open: boolean;
  /** The gap whose button was used: its first passage takes the focus once revealed. */
  openedGap: number | null;
  /** Set when the history was folded again: the first gap button takes the focus back. */
  refocus: boolean;
  expand: (gap: number) => void;
};

const ExpanderContext = createContext<Expander>({ open: true, openedGap: null, refocus: false, expand: () => {} });

/**
 * One switch for the whole token history: the gap buttons unfold every folded passage at once,
 * and a « Réduire » button under the history folds them back.
 */
export function HistoryExpander({ collapseLabel, children }: { collapseLabel: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [openedGap, setOpenedGap] = useState<number | null>(null);
  const [refocus, setRefocus] = useState(false);
  const expand = (gap: number) => {
    setOpenedGap(gap);
    setRefocus(false);
    setOpen(true);
  };
  return (
    <ExpanderContext.Provider value={{ open, openedGap, refocus, expand }}>
      {children}
      {open && (
        <Button
          variant="soft"
          className="mt-2 h-12 text-sm text-ink"
          aria-expanded="true"
          onClick={() => {
            setOpen(false);
            setOpenedGap(null);
            setRefocus(true);
          }}
        >
          {collapseLabel}
        </Button>
      )}
    </ExpanderContext.Provider>
  );
}

/** The timeline button that stands for a run of folded passages. */
export function HistoryGap({ gap, label }: { gap: number; label: string }) {
  const { open, refocus, expand } = useContext(ExpanderContext);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open && refocus && gap === 0) button.current?.focus();
  }, [open, refocus, gap]);
  if (open) return null;
  return (
    <GapRow>
      <Button
        ref={button}
        variant="soft"
        className="mb-4 h-12 flex-1 text-sm text-ink"
        aria-expanded="false"
        onClick={() => expand(gap)}
      >
        {label}
      </Button>
    </GapRow>
  );
}

/** The timeline rail beside a stretch of passages that are not shown. */
export function GapRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <div className="flex w-4 flex-col items-center">
        <span className="w-0.5 flex-1 bg-line" />
      </div>
      {children}
    </div>
  );
}

/** A folded passage: rendered only once the history is unfolded. */
export function FoldedPassage({ gapStart, children }: { gapStart: number | null; children: React.ReactNode }) {
  const { open, openedGap } = useContext(ExpanderContext);
  const ref = useRef<HTMLDivElement>(null);
  const takesFocus = open && gapStart !== null && gapStart === openedGap;
  useEffect(() => {
    if (takesFocus) ref.current?.focus();
  }, [takesFocus]);
  if (!open) return null;
  return (
    <div ref={ref} tabIndex={gapStart !== null ? -1 : undefined} className="outline-none">
      {children}
    </div>
  );
}
