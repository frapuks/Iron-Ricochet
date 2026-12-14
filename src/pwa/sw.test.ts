import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";

type Handler = (event: unknown) => void;

function loadWorker(clientsList: unknown[] = []) {
  const handlers: Record<string, Handler> = {};
  const showNotification = vi.fn(async () => {});
  const openWindow = vi.fn(async () => {});
  const self = {
    location: { origin: "https://ricochet.test" },
    addEventListener: (type: string, h: Handler) => {
      handlers[type] = h;
    },
    registration: { showNotification },
    clients: { matchAll: vi.fn(async () => clientsList), openWindow },
  };
  const code = readFileSync(path.join(process.cwd(), "public", "sw.js"), "utf8");
  vm.runInNewContext(code, { self, URL, JSON, Promise });
  return { handlers, showNotification, openWindow };
}

async function push(w: ReturnType<typeof loadWorker>, data: unknown) {
  const waits: Promise<unknown>[] = [];
  w.handlers.push({ data: data === undefined ? null : { json: () => data }, waitUntil: (p: Promise<unknown>) => waits.push(p) });
  await Promise.all(waits);
}

async function click(w: ReturnType<typeof loadWorker>, url: unknown) {
  const waits: Promise<unknown>[] = [];
  const close = vi.fn();
  w.handlers.notificationclick({ notification: { close, data: url === undefined ? undefined : { url } }, waitUntil: (p: Promise<unknown>) => waits.push(p) });
  await Promise.all(waits);
  return close;
}

describe("service worker", () => {
  it("shows a push notification", async () => {
    const w = loadWorker();
    await push(w, { title: "Ricochet", body: "B", url: "/j/X", tag: "token-X" });
    expect(w.showNotification).toHaveBeenCalledWith("Ricochet", { body: "B", tag: "token-X", icon: "/icon/192", data: { url: "/j/X" } });
  });

  it("shows nothing without data", async () => {
    const w = loadWorker();
    await push(w, undefined);
    expect(w.showNotification).not.toHaveBeenCalled();
  });

  it("opens a window on click when none is open", async () => {
    const w = loadWorker();
    const close = await click(w, "/j/X");
    expect(close).toHaveBeenCalled();
    expect(w.openWindow).toHaveBeenCalledWith("/j/X");
  });

  it("falls back to /notifications for an unsafe url", async () => {
    for (const bad of ["https://evil.test", "//evil.test", "/\\evil.test", "/\t/evil.test", undefined, 42]) {
      const w = loadWorker();
      await click(w, bad);
      expect(w.openWindow).toHaveBeenCalledWith("/notifications");
    }
  });

  it("focuses and navigates an open same-origin window", async () => {
    const focus = vi.fn(async function (this: unknown) { return this; });
    const navigate = vi.fn(async () => {});
    const w = loadWorker([{ url: "https://other.test/x", focus: vi.fn(), navigate: vi.fn() }, { url: "https://ricochet.test/", focus, navigate }]);
    await click(w, "/j/X");
    expect(navigate).toHaveBeenCalledWith("/j/X");
    expect(focus).toHaveBeenCalled();
    expect(w.openWindow).not.toHaveBeenCalled();
  });

  it("shows nothing for null data or a missing title", async () => {
    const w = loadWorker();
    await push(w, null);
    await push(w, { body: "B" });
    expect(w.showNotification).not.toHaveBeenCalled();
  });

  it("opens a window when navigating the open client fails", async () => {
    const focus = vi.fn(async () => {});
    const navigate = vi.fn(async () => { throw new Error("uncontrolled"); });
    const w = loadWorker([{ url: "https://ricochet.test/", focus, navigate }]);
    await click(w, "/j/X");
    expect(w.openWindow).toHaveBeenCalledWith("/j/X");
  });

  it("has no fetch or install handler", () => {
    const w = loadWorker();
    expect(Object.keys(w.handlers).sort()).toEqual(["notificationclick", "push"]);
  });
});
