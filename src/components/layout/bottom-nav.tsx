"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { isNavItemActive, NAV_ITEMS, type NavKey } from "./nav-items";

const ICON_PROPS = {
  width: 22,
  height: 22,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

function NavIcon({ name, active }: { name: NavKey; active: boolean }) {
  const strokeWidth = active ? 2 : 1.8;
  switch (name) {
    case "home":
      return (
        <svg {...ICON_PROPS} strokeWidth={strokeWidth}>
          <path d="M4 11l8-7 8 7v9H4z" />
          <path d="M10 20v-5h4v5" />
        </svg>
      );
    case "tokens":
      return (
        <svg {...ICON_PROPS} strokeWidth={strokeWidth}>
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3.5" />
        </svg>
      );
    case "scan":
      return (
        <svg {...ICON_PROPS} width={24} height={24} strokeWidth={2}>
          <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" />
          <path d="M8 12h8" />
        </svg>
      );
    case "notifications":
      return (
        <svg {...ICON_PROPS} strokeWidth={strokeWidth}>
          <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" />
          <path d="M10 21h4" />
        </svg>
      );
    case "account":
      return (
        <svg {...ICON_PROPS} strokeWidth={strokeWidth}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
        </svg>
      );
  }
}

export function BottomNav({ hasUnread }: { hasUnread: boolean }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const [unread, setUnread] = useState(hasUnread);
  const firstRender = useRef(true);
  const latest = useRef(0);

  // A fresh server render is the truth.
  const [seenFromServer, setSeenFromServer] = useState(hasUnread);
  if (seenFromServer !== hasUnread) {
    setSeenFromServer(hasUnread);
    setUnread(hasUnread);
  }

  // Layouts do not re-render on client navigation: check again after each path change and when the tab comes back.
  useEffect(() => {
    let active = true;
    const skip = firstRender.current;
    firstRender.current = false;
    const check = async () => {
      const ticket = ++latest.current;
      try {
        const res = await fetch("/api/notifications/unread", { cache: "no-store" });
        if (!res.ok) return;
        const body = (await res.json()) as { unread?: unknown };
        if (active && ticket === latest.current && typeof body.unread === "boolean") setUnread(body.unread);
      } catch {
        // Keep the last known state.
      }
    };
    if (!skip) void check();
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname]);

  return (
    <nav
      aria-label={t("label")}
      className="fixed inset-x-0 bottom-0 z-20 mx-auto grid max-w-[480px] grid-cols-5 items-end border-t border-[#F0E6E1] bg-white px-1.5 pt-2 pb-[calc(14px+env(safe-area-inset-bottom))] min-h-[calc(var(--nav-h)+env(safe-area-inset-bottom))]"
    >
      {NAV_ITEMS.map((item) => {
        const active = isNavItemActive(pathname, item.href);
        // One string: a visually hidden span makes Chromium insert a space before the comma.
        const unreadLabel = item.key === "notifications" && unread ? `${t(item.key)}${t("unreadHint")}` : undefined;
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={active ? "page" : undefined}
            aria-label={unreadLabel}
            className={cn(
              "flex flex-col items-center gap-1 text-[11px] outline-none focus-visible:ring-2 focus-visible:ring-primary",
              item.central ? "text-primary font-bold" : "min-h-12 justify-end",
              !item.central && (active ? "text-primary font-bold" : "text-ink-muted font-semibold"),
            )}
          >
            {item.central ? (
              <span className="-mt-[26px] flex size-[58px] items-center justify-center rounded-full border-4 border-white bg-primary text-white shadow-[0_6px_16px_-4px_rgba(161,57,35,0.4)]">
                <NavIcon name={item.key} active={active} />
              </span>
            ) : (
              <span className="relative">
                <NavIcon name={item.key} active={active} />
                {item.key === "notifications" && unread && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-0.5 size-[9px] rounded-full border-2 border-white bg-[#A13923] box-content"
                  />
                )}
              </span>
            )}
            {t(item.key)}
          </Link>
        );
      })}
    </nav>
  );
}
