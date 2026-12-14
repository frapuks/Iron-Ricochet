import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../messages/fr.json";

const nav = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

import { BottomNav } from "./bottom-nav";

function ui(hasUnread: boolean) {
  return (
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <BottomNav hasUnread={hasUnread} />
    </NextIntlClientProvider>
  );
}

const fetchMock = vi.fn();

beforeEach(() => {
  nav.pathname = "/";
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ unread: false }) });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("BottomNav unread dot", () => {
  it("adds the hint to the Notifications link when there are unread notifications", () => {
    render(ui(true));
    expect(screen.getByRole("link", { name: "Notifications, nouvelles notifications" })).toBeInTheDocument();
  });

  it("has no hint when everything is read", () => {
    render(ui(false));
    expect(screen.getByRole("link", { name: "Notifications" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /nouvelles notifications/ })).toBeNull();
  });

  it("does not fetch on the first render", () => {
    render(ui(false));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("re-checks on a path change and shows the dot", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ unread: true }) });
    const { rerender } = render(ui(false));
    nav.pathname = "/tokens";
    rerender(ui(false));
    await waitFor(() => expect(screen.getByRole("link", { name: "Notifications, nouvelles notifications" })).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/notifications/unread");
  });

  it("re-checks when the tab becomes visible", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ unread: true }) });
    render(ui(false));
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(screen.getByRole("link", { name: "Notifications, nouvelles notifications" })).toBeInTheDocument());
  });
});
