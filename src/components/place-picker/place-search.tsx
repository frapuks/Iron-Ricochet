"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import type { Place } from "@/lib/place-picker-state";

const DEBOUNCE_MS = 600;

type Phase = "idle" | "loading" | "done" | "error";

export function PlaceSearch({ onPick }: { onPick: (place: Place) => void }) {
  const t = useTranslations("place");
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setPhase("loading");
      try {
        const res = await fetch(`/api/places/search?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        if (!res.ok) throw new Error(String(res.status));
        setResults((await res.json()) as Place[]);
        setPhase("done");
      } catch (error) {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) return;
        setResults([]);
        setPhase("error");
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const short = query.trim().length < 2;
  const message =
    short || phase === "idle"
      ? null
      : phase === "loading"
        ? t("searching")
        : phase === "error"
          ? t("error")
          : results.length === 0
            ? t("noResults")
            : null;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={inputId} className="sr-only">
        {t("searchLabel")}
      </label>
      <Input
        id={inputId}
        type="search"
        autoComplete="off"
        value={query}
        placeholder={t("searchPlaceholder")}
        maxLength={100}
        onChange={(e) => setQuery(e.target.value)}
      />
      <p role="status" aria-live="polite" className={message ? "text-[13px] leading-[19px] text-ink-muted" : "sr-only"}>
        {message}
      </p>
      {!short && phase === "done" && results.length > 0 ? (
        <ul aria-label={t("results")} className="flex flex-col gap-1">
          {results.map((p) => (
            <li key={`${p.label}-${p.lat}-${p.lng}`}>
              <button
                type="button"
                onClick={() => onPick(p)}
                className="min-h-11 w-full rounded-2xl bg-soft px-4 py-2 text-left text-[15px] text-ink"
              >
                {p.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
