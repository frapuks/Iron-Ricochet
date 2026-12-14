"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const ITEMS = [
  { key: "reports", href: "/admin/reports" },
  { key: "tokens", href: "/admin/tokens" },
  { key: "users", href: "/admin/users" },
  { key: "log", href: "/admin/log" },
] as const;

export function AdminNav({ count }: { count: number }) {
  const t = useTranslations("admin.nav");
  const pathname = usePathname();
  return (
    <nav aria-label={t("label")} className="max-lg:-mx-4 max-lg:overflow-x-auto max-lg:px-4 lg:w-56 lg:shrink-0">
      <ul className="flex gap-2 lg:flex-col">
        {ITEMS.map(({ key, href }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={key} className="shrink-0">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center justify-between gap-3 rounded-[14px] px-3.5 text-[15px] font-bold whitespace-nowrap",
                  active ? "bg-soft text-primary" : "text-ink-muted hover:bg-soft/60",
                )}
              >
                {t(key)}
                {key === "reports" && count > 0 ? (
                  <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-white">
                    <span aria-hidden="true">{count}</span>
                    <span className="sr-only">{t("pending", { count })}</span>
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
