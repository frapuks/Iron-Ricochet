import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../../messages/fr.json";

vi.mock("./actions", () => ({ openNotificationAction: vi.fn(), markAllReadAction: vi.fn() }));

import type { NotificationItem } from "@/server/notifications";
import { NotificationList, NotificationsTitle } from "./notification-list";

const now = new Date("2026-12-14T15:00:00Z");
const createdAt = new Date("2026-12-14T13:00:00Z");

function show(items: NotificationItem[]) {
  render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <NotificationList items={items} now={now} />
    </NextIntlClientProvider>,
  );
}

describe("NotificationList", () => {
  afterEach(cleanup);

  it("shows an unread passage with its city and the unread dot", () => {
    show([{ id: "1", read: false, createdAt, kind: "newPassage", code: "9P3Q-XW7A-KD4N", city: "Lyon" }]);
    expect(screen.getByText("Ton jeton 9P3Q-XW7A-KD4N vient d’arriver à Lyon.")).toBeInTheDocument();
    expect(screen.getByLabelText("Non lue")).toBeInTheDocument();
    expect(screen.getByText("il y a 2 h")).toBeInTheDocument();
  });

  it("shows no dot when everything is read", () => {
    show([{ id: "1", read: true, createdAt, kind: "reportResolved" }]);
    expect(screen.getByText("Ton signalement a été traité.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Non lue")).toBeNull();
  });

  it("says a new passage without a city", () => {
    show([{ id: "1", read: true, createdAt, kind: "newPassage", code: "9P3Q-XW7A-KD4N", city: null }]);
    expect(screen.getByText("Ton jeton 9P3Q-XW7A-KD4N a fait un nouveau passage.")).toBeInTheDocument();
  });

  it("names a masked giver generically", () => {
    show([{ id: "1", read: true, createdAt, kind: "giverVersion", code: "9P3Q-XW7A-KD4N", giverName: { masked: true } }]);
    expect(screen.getByText("Pseudo masqué a ajouté sa version sur ton passage.")).toBeInTheDocument();
  });

  it("names a named and an anonymous giver", () => {
    show([
      { id: "1", read: true, createdAt, kind: "giverVersion", code: "A", giverName: "Thomas" },
      { id: "2", read: true, createdAt, kind: "giverVersion", code: "B", giverName: null },
    ]);
    expect(screen.getByText("Thomas a ajouté sa version sur ton passage.")).toBeInTheDocument();
    expect(screen.getByText("Un détenteur anonyme a ajouté sa version sur ton passage.")).toBeInTheDocument();
  });

  it("shows the hidden-story notice", () => {
    show([{ id: "1", read: true, createdAt, kind: "storyHidden", code: "A" }]);
    expect(screen.getByText("Ton récit a été masqué par la modération.")).toBeInTheDocument();
  });
});

function title(hasUnread: boolean) {
  render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <NotificationsTitle hasUnread={hasUnread} />
    </NextIntlClientProvider>,
  );
}

describe("NotificationsTitle", () => {
  afterEach(cleanup);

  it("offers read-all whenever the server has an unread row, even past the 50 shown", () => {
    // The page passes hasUnreadNotifications(user.id), which counts every row, not only the visible ones.
    title(true);
    expect(screen.getByRole("heading", { level: 1, name: "Notifications" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tout marquer lu" })).toBeInTheDocument();
  });

  it("hides read-all when nothing is unread", () => {
    title(false);
    expect(screen.getByRole("heading", { level: 1, name: "Notifications" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tout marquer lu" })).toBeNull();
  });

  it("lays the title row out as a wrapping flex row, not an absolute overlay", () => {
    title(true);
    const row = screen.getByRole("heading", { level: 1 }).parentElement!;
    expect(row.className).toContain("flex");
    expect(row.className).toContain("justify-between");
    expect(row.className).toContain("items-center");
    expect(row.className).toContain("flex-wrap");
    expect(screen.getByRole("button", { name: "Tout marquer lu" }).closest("form")!.className).not.toContain("absolute");
  });
});
