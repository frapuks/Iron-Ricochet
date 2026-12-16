"use client";

import { useLocale, useTranslations } from "next-intl";
import { nameKind, type DisplayName } from "@/lib/display-name";
import { notificationWhen } from "@/lib/notification-time";
import type { NotificationItem } from "@/server/notifications";
import { markAllReadAction, openNotificationAction } from "./actions";

const ICONS = {
  pin: "M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10zM12 11h.01",
  chat: "M4 5h16v11H8l-4 4z",
  eye: "M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.7 9.7 0 0 1 12 5c5 0 9 5 9 7a12 12 0 0 1-2.2 3M6.6 6.6C4.4 8 3 10.4 3 12c0 2 4 7 9 7a9.3 9.3 0 0 0 4.4-1.1",
  check: "M5 12.5l4.5 4.5L19 7.5",
} as const;

const ICON_BY_KIND = {
  newPassage: ICONS.pin,
  giverVersion: ICONS.chat,
  storyHidden: ICONS.eye,
  reportResolved: ICONS.check,
} as const;

/** `hasUnread` comes from the server over every row: the list only shows the latest 50. */
export function NotificationsTitle({ hasUnread }: { hasUnread: boolean }) {
  const t = useTranslations("notifications");
  return (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
      <h1 className="font-serif text-[32px] leading-10 font-normal">{t("title")}</h1>
      {hasUnread && (
        <form action={markAllReadAction}>
          <button
            type="submit"
            className="h-11 cursor-pointer px-1 text-[13px] font-semibold text-primary outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("readAll")}
          </button>
        </form>
      )}
    </div>
  );
}

export function NotificationList({ items, now }: { items: NotificationItem[]; now: Date }) {
  const t = useTranslations("notifications");
  const tToken = useTranslations("token");
  const locale = useLocale() === "en" ? "en" : "fr";

  function giverLabel(name: DisplayName): string {
    if (typeof name === "string") return name;
    return nameKind(name) === "masked" ? tToken("masked") : tToken("anonymous");
  }

  function textOf(item: NotificationItem): string {
    switch (item.kind) {
      case "newPassage":
        return item.city === null
          ? t("newPassageNoCity", { code: item.code })
          : t("newPassage", { code: item.code, city: item.city });
      case "giverVersion":
        return t("giverVersion", { name: giverLabel(item.giverName) });
      case "storyHidden":
        return t("storyHidden");
      case "reportResolved":
        return t("reportResolved");
    }
  }

  return (
    <>
      {items.map((item) => (
        <form key={item.id} action={openNotificationAction.bind(null, item.id)}>
          <button
            type="submit"
            className={`flex w-full cursor-pointer items-start gap-3 rounded-[20px] border border-card-line p-3.5 text-left text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              item.read ? "bg-transparent" : "bg-white"
            }`}
          >
            <span
              className="flex size-10 shrink-0 items-center justify-center rounded-full"
              style={{ background: item.read ? "var(--color-soft)" : "var(--color-peach)" }}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                style={{ stroke: item.read ? "var(--color-ink-muted)" : "var(--color-primary)" }}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d={ICON_BY_KIND[item.kind]} />
              </svg>
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
              <span className={`text-[15px] leading-[22px] ${item.read ? "font-normal" : "font-semibold"}`}>
                {textOf(item)}
              </span>
              <span className="text-[13px] text-ink-muted">
                {notificationWhen(item.createdAt, now, locale, t("justNow"))}
              </span>
            </span>
            {!item.read && (
              <span aria-label={t("unread")} role="img" className="mt-1.5 size-2.5 shrink-0 rounded-full bg-primary" />
            )}
          </button>
        </form>
      ))}
    </>
  );
}
