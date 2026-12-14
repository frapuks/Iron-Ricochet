import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../../messages/fr.json";

vi.mock("./actions", () => ({ openNotificationAction: vi.fn(), markAllReadAction: vi.fn() }));

import type { NotificationItem } from "@/server/notifications";
import { NotificationList } from "./notification-list";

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

  it("shows an unread passage with its city, the unread dot and the read-all button", () => {
    show([{ id: "1", read: false, createdAt, kind: "newPassage", code: "9P3Q-XW7A-KD4N", city: "Lyon" }]);
    expect(screen.getByText("Ton jeton 9P3Q-XW7A-KD4N vient d’arriver à Lyon.")).toBeInTheDocument();
    expect(screen.getByLabelText("Non lue")).toBeInTheDocument();
    expect(screen.getByText("il y a 2 h")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tout marquer lu" })).toBeInTheDocument();
  });

  it("shows neither dot nor read-all when everything is read", () => {
    show([{ id: "1", read: true, createdAt, kind: "reportResolved" }]);
    expect(screen.getByText("Ton signalement a été traité.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Non lue")).toBeNull();
    expect(screen.queryByRole("button", { name: "Tout marquer lu" })).toBeNull();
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
