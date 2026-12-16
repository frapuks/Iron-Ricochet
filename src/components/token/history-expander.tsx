"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type Expander = {
  /** Whether a gap is unfolded; without a HistoryExpander every passage is shown. */
  isOpen: (gap: number) => boolean;
  /** The gap whose button was used last: its first passage takes the focus once revealed. */
  openedGap: number | null;
  /** Set when the history was folded again: the first gap button takes the focus back. */
  refocus: boolean;
  expand: (gap: number) => void;
};

const ExpanderContext = createContext<Expander>({ isOpen: () => true, openedGap: null, refocus: false, expand: () => {} });

/**
 * The folds of a token history: each gap button unfolds only its own passages, and a
 * « Réduire » button under the history folds every one back.
 */
export function HistoryExpander({ collapseLabel, children }: { collapseLabel: string; children: React.ReactNode }) {
  const [opened, setOpened] = useState<number[]>([]);
  const [openedGap, setOpenedGap] = useState<number | null>(null);
  const [refocus, setRefocus] = useState(false);
  const expand = (gap: number) => {
    setOpenedGap(gap);
    setRefocus(false);
    setOpened((current) => (current.includes(gap) ? current : [...current, gap]));
  };
  const isOpen = (gap: number) => opened.includes(gap);
  return (
    <ExpanderContext.Provider value={{ isOpen, openedGap, refocus, expand }}>
      {children}
      {opened.length > 0 && (
        <Button
          variant="soft"
          className="mt-2 h-12 text-sm text-ink"
          aria-expanded="true"
          onClick={() => {
            setOpened([]);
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
  const { isOpen, refocus, expand } = useContext(ExpanderContext);
  const open = isOpen(gap);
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

/** A folded passage: rendered only once its gap is unfolded. */
export function FoldedPassage({ gap, opensGap, children }: { gap: number; opensGap: boolean; children: React.ReactNode }) {
  const { isOpen, openedGap } = useContext(ExpanderContext);
  const open = isOpen(gap);
  const ref = useRef<HTMLDivElement>(null);
  const takesFocus = open && opensGap && gap === openedGap;
  useEffect(() => {
    if (takesFocus) ref.current?.focus();
  }, [takesFocus]);
  if (!open) return null;
  return (
    <div ref={ref} tabIndex={opensGap ? -1 : undefined} className="outline-none">
      {children}
    </div>
  );
}
